// src/course/course.service.ts
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, CourseStatus, CourseVisibility, EnrollmentStatus, CourseHighlightType } from '@prisma/client';
import { PublicCourseListQueryDto, CourseSort } from './public/dto/public-course-list.query.dto';
import { AccessService } from './access.service';
import { JwtUser } from '../common/auth/jwt-user.type';
import { CreateCategoryDto, UpdateCategoryDto } from './admin/dto/category.dto';
import { CreateSubCategoryDto, UpdateSubCategoryDto } from './admin/dto/subcategory.dto';
import { CreateCourseDto, SetCourseTagsDto, UpdateCourseDto } from './admin/dto/course.dto';
import { CreateSectionDto, UpdateSectionDto } from './admin/dto/section.dto';
import { CreateLectureDto, UpdateLectureDto } from './admin/dto/lecture.dto';
import { CreateQuizDto, UpdateQuizDto } from './admin/dto/quiz.dto';
import { CreateQuestionDto, CreateOptionDto, UpdateOptionDto, UpdateQuestionDto } from './admin/dto/quiz-question.dto';
import { UpdateProgressDto, SubmitQuizDto, SubmitReviewDto } from './me/dto/me.dto';
import { CourseHighlightTypeDto, CreateCourseHighlightDto, UpdateCourseHighlightDto } from './admin/dto/course-highlight.dto';
import { randomUUID } from 'crypto';
import { CreateTagDto, UpdateTagDto } from './admin/dto/tag.dto';
import { AnswerQuizQuestionDto } from './me/dto/quiz.dto';
import { UserClient } from './me/employee.client';

@Injectable()
export class CourseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly userClient: UserClient
  ) {}

  // ---------------------------
  // PUBLIC: LIST (search/sort/filter)
  // ---------------------------
// inside CourseService

 // inside CourseService

async publicList(dto: PublicCourseListQueryDto) {
  const limit = Math.min(dto.limit ?? 20, 50);
  const cursorId = dto.cursor ? Number(dto.cursor) : undefined;

  // --- parse dates safely ---
  const publishedFrom = dto.publishedFrom ? new Date(dto.publishedFrom) : undefined;
  const publishedTo = dto.publishedTo ? new Date(dto.publishedTo) : undefined;

  // -----------------------------
  // ✅ BASE WHERE (non-search path)
  // -----------------------------
  const baseWhere: Prisma.CourseWhereInput = {
    status: CourseStatus.PUBLISHED,
    deletedAt: null,
    visibility: CourseVisibility.PUBLIC,

    ...(dto.categoryId ? { categoryId: dto.categoryId } : {}),
    ...(dto.subCategoryId ? { subCategoryId: dto.subCategoryId } : {}),
    ...(dto.organizationUuid ? { organizationUuid: dto.organizationUuid } : {}),
    ...(dto.level ? { level: dto.level } : {}),
    ...(dto.language ? { language: dto.language } : {}),

    ...(publishedFrom || publishedTo
      ? {
          publishedAt: {
            ...(publishedFrom ? { gte: publishedFrom } : {}),
            ...(publishedTo ? { lte: publishedTo } : {}),
          },
        }
      : {}),
  };

  // price filter
  if (dto.minPrice != null || dto.maxPrice != null) {
    const min = dto.minPrice ?? 0;
    const max = dto.maxPrice ?? 99999999;

    // offerPrice available হলে offerPrice range, না হলে price range
    (baseWhere as any).OR = [
      { offerPrice: { gte: min, lte: max } },
      { offerPrice: null, price: { gte: min, lte: max } },
    ];
  }

  // tags filter
  if (dto.tagSlugs?.length) {
    baseWhere.CourseTag = {
      some: { Tag: { slug: { in: dto.tagSlugs }, isActive: true } },
    };
  }

  // =====================================================
  // 🔍 FULLTEXT SEARCH PATH (raw SQL + filters)
  // =====================================================
  if (dto.q && dto.q.trim()) {
    const q = dto.q.trim();

    const filters: Prisma.Sql[] = [
      Prisma.sql`c.status = 'PUBLISHED'`,
      Prisma.sql`c."deletedAt" IS NULL`,
      Prisma.sql`c.visibility = 'PUBLIC'`,
    ];

    if (cursorId) filters.push(Prisma.sql`c.id < ${cursorId}`);
    if (dto.categoryId) filters.push(Prisma.sql`c."categoryId" = ${dto.categoryId}`);
    if (dto.subCategoryId) filters.push(Prisma.sql`c."subCategoryId" = ${dto.subCategoryId}`);
    if (dto.organizationUuid) filters.push(Prisma.sql`c."organizationUuid" = ${dto.organizationUuid}`);
    if (dto.level) filters.push(Prisma.sql`c.level = ${dto.level}`);
    if (dto.language) filters.push(Prisma.sql`c.language = ${dto.language}`);

    if (publishedFrom) filters.push(Prisma.sql`c."publishedAt" >= ${publishedFrom}`);
    if (publishedTo) filters.push(Prisma.sql`c."publishedAt" <= ${publishedTo}`);

    // price filter in raw sql
    if (dto.minPrice != null || dto.maxPrice != null) {
      const min = dto.minPrice ?? 0;
      const max = dto.maxPrice ?? 99999999;

      filters.push(Prisma.sql`(
        (c."offerPrice" IS NOT NULL AND c."offerPrice" BETWEEN ${min} AND ${max})
        OR
        (c."offerPrice" IS NULL AND c.price BETWEEN ${min} AND ${max})
      )`);
    }

    // tags filter in raw sql (EXISTS)
    if (dto.tagSlugs?.length) {
      filters.push(Prisma.sql`
        EXISTS (
          SELECT 1
          FROM "CourseTag" ct
          JOIN "Tag" t ON t.id = ct."tagId"
          WHERE ct."courseId" = c.id
            AND t.slug IN (${Prisma.join(dto.tagSlugs)})
            AND t."isActive" = true
        )
      `);
    }

    // ✅ TS-safe join
 const whereSql: Prisma.Sql =
  filters.length === 0
    ? Prisma.sql`TRUE`
    : Prisma.sql`${Prisma.join(filters, ' AND ')}`;

    // 1) raw search → ids
    const rows = await this.prisma.$queryRaw<{ id: number; rank: number }[]>(
      Prisma.sql`
        SELECT
          c.id,
          ts_rank(
            to_tsvector(
              'simple',
              coalesce(c.title,'') || ' ' ||
              coalesce(c."shortDescription",'') || ' ' ||
              coalesce(c.description,'')
            ),
            plainto_tsquery('simple', ${q})
          ) AS rank
        FROM "Course" c
        WHERE ${whereSql}
          AND to_tsvector(
            'simple',
            coalesce(c.title,'') || ' ' ||
            coalesce(c."shortDescription",'') || ' ' ||
            coalesce(c.description,'')
          ) @@ plainto_tsquery('simple', ${q})
        ORDER BY rank DESC, c."ratingAvg" DESC, c.id DESC
        LIMIT ${limit + 1}
      `,
    );

    const hasNext = rows.length > limit;
    const pageRows = hasNext ? rows.slice(0, limit) : rows;
    const ids = pageRows.map((r) => r.id);

    if (!ids.length) return { items: [], nextCursor: null };

    // 2) load details with Prisma
    const courses = await this.prisma.course.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        uuid: true,
        title: true,
        slug: true,
        thumbnailUrl: true,
        description: true,
        price: true,
        offerPrice: true,
        currency: true,
        ratingAvg: true,
        ratingCount: true,
        enrollmentCount: true,
        publishedAt: true,

        Category: { select: { id: true, name: true, slug: true } },
        CourseTag: { select: { Tag: { select: { id: true, name: true, slug: true } } } },
      },
    });

    // preserve rank order
    const map = new Map(courses.map((c) => [c.id, c]));
    const items = ids.map((id) => {
      const c = map.get(id)!;
      return {
        id: c.id,
        uuid: c.uuid,
        title: c.title,
        slug: c.slug,
        thumbnailUrl: c.thumbnailUrl,
        description: c.description,
        price: c.price,
        offerPrice: c.offerPrice,
        currency: c.currency,
        ratingAvg: c.ratingAvg,
        ratingCount: c.ratingCount,
        enrollmentCount: c.enrollmentCount,
        publishedAt: c.publishedAt,
        category: c.Category,
        tags: c.CourseTag.map((ct) => ct.Tag),
      };
    });

    const nextCursor = hasNext ? String(ids[ids.length - 1]) : null;
    return { items, nextCursor };
  }

  // =====================================================
  // 📦 NORMAL LIST PATH (Prisma findMany + filters)
  // =====================================================
  const orderBy = this.mapOrder(dto.sort);

  const rows = await this.prisma.course.findMany({
    where: { ...baseWhere, ...(cursorId ? { id: { lt: cursorId } } : {}) },
    select: {
      id: true,
      uuid: true,
      title: true,
      slug: true,
      thumbnailUrl: true,
      description: true,
      price: true,
      offerPrice: true,
      currency: true,
      ratingAvg: true,
      ratingCount: true,
      enrollmentCount: true,
      publishedAt: true,

      Category: { select: { id: true, name: true, slug: true } },
      CourseTag: { select: { Tag: { select: { id: true, name: true, slug: true } } } },
    },
    orderBy,
    take: limit + 1,
  });

  const hasNext = rows.length > limit;
  const sliced = hasNext ? rows.slice(0, limit) : rows;

  const items = sliced.map((c) => ({
    id: c.id,
    uuid: c.uuid,
    title: c.title,
    slug: c.slug,
    thumbnailUrl: c.thumbnailUrl,
    description: c.description,
    price: c.price,
    offerPrice: c.offerPrice,
    currency: c.currency,
    ratingAvg: c.ratingAvg,
    ratingCount: c.ratingCount,
    enrollmentCount: c.enrollmentCount,
    publishedAt: c.publishedAt,
    category: c.Category,
    tags: c.CourseTag.map((ct) => ct.Tag),
  }));

  const nextCursor = hasNext ? String(sliced[sliced.length - 1].id) : null;
  return { items, nextCursor };
}



  private mapOrder(sort?: CourseSort): Prisma.CourseOrderByWithRelationInput[] {
    switch (sort) {
      case CourseSort.PRICE_LOW:
        return [{ offerPrice: 'asc' }, { price: 'asc' }, { id: 'desc' }];
      case CourseSort.PRICE_HIGH:
        return [{ offerPrice: 'desc' }, { price: 'desc' }, { id: 'desc' }];
      case CourseSort.TOP_RATED:
        return [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }, { id: 'desc' }];
      case CourseSort.POPULAR:
        return [{ enrollmentCount: 'desc' }, { id: 'desc' }];
      case CourseSort.NEWEST:
      default:
        return [{ publishedAt: 'desc' }, { id: 'desc' }];
    }
  }

  async publicDetailBySlug(id: number) {
  const c = await this.prisma.course.findUnique({
  where: {
    id,
    deletedAt: null,
    status: CourseStatus.PUBLISHED,
    visibility: CourseVisibility.PUBLIC,
  },
  include: {
    Category: true,
    SubCategory: true,
    CourseHighlight: {
    orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
    select: { id: true, type: true, text: true, sortOrder: true },

  },
CourseTag: {
        include: { Tag: true },
        orderBy: { id: 'asc' },
      },
    CourseSection: {
      orderBy: { sortOrder: 'asc' },
      include: {
        Lecture: {
          orderBy: { sortOrder: 'asc' },
          select: { id: true, title: true, durationSec: true, isPreview: true, contentType:true },
        },
        Quiz: {
          orderBy: { sortOrder: 'asc' },
          select: { id: true, title: true, timeLimitSec: true },
        },
      },
    },

    CourseReview: { take: 10, orderBy: { createdAt: 'desc' } },
  },
});

    if (!c) throw new NotFoundException('Course not found');
    return c;
  }

  // ---------------------------
  // USER (ME): ENROLL & MY COURSES
  // ---------------------------
  async enroll(user: JwtUser, courseId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: Number(courseId), deletedAt: null, status: CourseStatus.PUBLISHED },
      select: { id: true, visibility: true, organizationUuid: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    await this.access.assertCanViewCourse(course.id, user);

    const res = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.enrollment.findUnique({
        where: { courseId_userUuid: { courseId: course.id, userUuid: user.sub } },
        select: { id: true },
      });
      if (existing) return existing;

      const created = await tx.enrollment.create({
        data: { courseId: course.id, userUuid: user.sub, status: EnrollmentStatus.NOT_STARTED },
        select: { id: true },
      });

      await tx.course.update({
        where: { id: course.id },
        data: { enrollmentCount: { increment: 1 } },
      });

      return created;
    });

    return { ok: true, enrollmentId: res.id };
  }

  async myCourses(user: JwtUser, status?: 'NOT_STARTED' | 'ACTIVE' | 'COMPLETED') {
    return this.prisma.enrollment.findMany({
      where: { userUuid: user.sub, ...(status ? { status: status as any } : {}) },
      orderBy: { enrolledAt: 'desc' },
      select: {
        id: true,
        status: true,
        progressPercent: true,
        enrolledAt: true,
        completedAt: true,
        Course: {
          select: { id:true, uuid: true, title: true, slug: true, thumbnailUrl: true, price: true, offerPrice: true, currency: true , CourseTag: {
        include: { Tag: true },
        orderBy: { id: 'asc' },
      }, Category:true, description:true, CourseHighlight:true},
        },
      },
    });
  }




  async getLectureForUser(user: JwtUser, courseId: number, lectureId: number) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId, deletedAt: null, status: CourseStatus.PUBLISHED },
      select: { id: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    await this.access.assertCanViewCourse(course.id, user);

    const lecture = await this.prisma.lecture.findFirst({
      where: { id: lectureId, courseId: course.id },
      select: {
        id: true, title: true, contentType: true, contentUrl: true, articleHtml: true,
        durationSec: true, isPreview: true, sectionId: true, sortOrder: true,
      },
    });
    if (!lecture) throw new NotFoundException('Lecture not found');

    // if not preview -> must be enrolled
    if (!lecture.isPreview) {
      await this.access.assertEnrolled(course.id, user);
    }

    return lecture;
  }

  async updateProgress(user: JwtUser, courseId: number, dto: UpdateProgressDto) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId, deletedAt: null, status: CourseStatus.PUBLISHED },
      select: { id: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    const enr = await this.access.assertEnrolled(course.id, user);

    const lecture = await this.prisma.lecture.findFirst({
      where: { id: dto.lectureId, courseId: course.id },
      select: { id: true },
    });
    if (!lecture) throw new NotFoundException('Lecture not found');

    const updated = await this.prisma.$transaction(async (tx) => {
     const p = await tx.lectureProgress.upsert({
  where: {
    enrollmentId_lectureId: {
      enrollmentId: enr.id,
      lectureId: lecture.id,
    },
  },
  update: {
    lastPositionSec: dto.lastPositionSec ?? 0,
    ...(dto.isCompleted != null ? { isCompleted: dto.isCompleted } : {}),
  },
  create: {
    enrollmentId: enr.id,
    lectureId: lecture.id,
    lastPositionSec: dto.lastPositionSec ?? 0,
    isCompleted: dto.isCompleted ?? false,
  } satisfies Prisma.LectureProgressUncheckedCreateInput,
});


      // recompute progressPercent cheaply (count completed / total lectures)
      const total = await tx.lecture.count({ where: { courseId: course.id } });
      const completed = await tx.lectureProgress.count({ where: { enrollmentId: enr.id, isCompleted: true } });
      const percent = total === 0 ? 0 : Math.floor((completed / total) * 100);

      const status = percent >= 100 ? EnrollmentStatus.COMPLETED : percent > 0 ? EnrollmentStatus.ACTIVE : EnrollmentStatus.NOT_STARTED;

      await tx.enrollment.update({
        where: { id: enr.id },
        data: { progressPercent: percent, status, ...(status === EnrollmentStatus.COMPLETED ? { completedAt: new Date() } : {}) },
      });

      return { progress: p, percent, status };
    });

    return updated;
  }

 async submitQuiz(user: JwtUser, courseId: number, quizId: number, _dto: SubmitQuizDto) {
  const enrollment = await this.prisma.enrollment.findFirst({
    where: { courseId, userUuid: user.sub }, // ✅ FIX
  });
  if (!enrollment) throw new ForbiddenException('Not enrolled');

  const answers = await this.prisma.quizQuestionAttempt.findMany({
    where: { enrollmentId: enrollment.id, quizId },
  });

  if (!answers.length) throw new BadRequestException('No answers submitted');

  const quiz = await this.prisma.quiz.findUnique({
    where: { id: quizId },
    select: { id: true, totalMarks: true, passMarkPercent: true },
  });
  if (!quiz) throw new NotFoundException('Quiz not found');

  const obtainedMarks = answers.reduce((s, a) => s + (a.marksObtained ?? 0), 0);

  const totalMarks = quiz.totalMarks ?? 0;
  const scorePercent = totalMarks > 0 ? Math.floor((obtainedMarks * 100) / totalMarks) : 0;
  const isPassed = scorePercent >= (quiz.passMarkPercent ?? 60);

  return this.prisma.quizAttempt.create({
    data: {
      enrollmentId: enrollment.id,
      quizId,
      obtainedMarks,
      totalMarks,
      totalQuestions: answers.length,
      scorePercent,
      isPassed,
    } satisfies Prisma.QuizAttemptUncheckedCreateInput, // ✅ helps typing
  });
}


async submitReview(user: JwtUser, courseId: number, dto: SubmitReviewDto, authToken?:string) {
  const course = await this.prisma.course.findUnique({
    where: { id: courseId, deletedAt: null, status: CourseStatus.PUBLISHED },
    select: { id: true },
  });
  if (!course) throw new NotFoundException('Course not found');

  await this.access.assertEnrolled(course.id, user);

  // 🔥 fetch snapshot once
  const userSnapshot = await this.userClient.getUserSnapshot(user.sub, authToken);

  const result = await this.prisma.$transaction(async (tx) => {
    const review = await tx.courseReview.upsert({
      where: {
        courseId_userUuid: {
          courseId: course.id,
          userUuid: user.sub,
        },
      },
      update: {
        rating: dto.rating,
        comment: dto.comment,
        userName: userSnapshot.name,
        userAvatar: userSnapshot.avatar,
      },
      create: {
        courseId: course.id,
        userUuid: user.sub,
        rating: dto.rating,
        comment: dto.comment,
        userName: userSnapshot.name,
        userAvatar: userSnapshot.avatar,
        userEmail: userSnapshot.email,
      },
    });

    const agg = await tx.courseReview.aggregate({
      where: { courseId: course.id },
      _avg: { rating: true },
      _count: { rating: true },
    });

    await tx.course.update({
      where: { id: course.id },
      data: {
        ratingAvg: new Prisma.Decimal(Number(agg._avg.rating ?? 0).toFixed(2)),
        ratingCount: agg._count.rating,
      },
    });

    return review;
  });

  return { ok: true, reviewId: result.id };
}
async getCertificate(user: JwtUser, courseId: number, authToken?:string) {
    console.log("hp ", );
  const course = await this.prisma.course.findUnique({
    where: { id: courseId, deletedAt: null },
    select: { id: true, title: true, isCertificateEnabled: true },
  });
  if (!course) throw new NotFoundException('Course not found');
  if (!course.isCertificateEnabled) throw new ForbiddenException('Certificate disabled');

  const enr = await this.access.assertEnrolled(course.id, user);
  if (enr.status !== EnrollmentStatus.COMPLETED) {
    throw new ForbiddenException('Course not completed');
  }

  const existing = await this.prisma.certificate.findFirst({
    where: { enrollmentId: enr.id },
  });
  console.log("hp ", existing);
  if (existing) return existing;

  // ✅ gather all stats + user snapshot
  const [stats, userSnap] = await Promise.all([
    this.computeCertificateStats(enr.id, course.id),
    this.userClient.getUserSnapshot(user.sub,authToken),
  ]);

  const certificateNo = `MPX-${course.id}-${enr.id}-${Date.now()}`;

  const payload = {
    certificateNo,
    issuedAt: new Date().toISOString(),
    course: {
      id: course.id,
      title: course.title,
    },
    user: {
      uuid: user.sub,
      fullName: userSnap.name,
      email: userSnap.email,
      avatar: userSnap.avatar,
    },
    progress: {
      totalWatchSec: stats.totalWatchSec,
      totalLectureDurationSec: stats.totalLectureDurationSec,
      totalLectures: stats.totalLectures,
    },
    score: stats.bestQuizAttempt
      ? {
          bestAttemptId: stats.bestQuizAttempt.id,
          scorePercent: stats.bestQuizAttempt.scorePercent,
          obtainedMarks: stats.bestQuizAttempt.obtainedMarks,
          totalMarks: stats.bestQuizAttempt.totalMarks,
          totalQuestions: stats.bestQuizAttempt.totalQuestions,
          correctCount: stats.bestQuizAttempt.correctCount,
          wrongCount: stats.bestQuizAttempt.wrongCount,
          submittedAt: stats.bestQuizAttempt.submittedAt,
          isPassed: stats.bestQuizAttempt.isPassed,
        }
      : null,
  };

  return this.prisma.certificate.create({
    data: {
      courseId: course.id,
      enrollmentId: enr.id,
      userUuid: user.sub,
      certificateNo,
      payloadJson: JSON.stringify(payload),
      qrData: certificateNo,
    },
  });
}

  // ---------------------------
  // ADMIN CRUD
  // ---------------------------
  createCategory(dto: CreateCategoryDto) {
    return this.prisma.category.create({ data: dto });
  }
  listCategories() {
    return this.prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] });
  }
  updateCategory(id: number, dto: UpdateCategoryDto) {
    return this.prisma.category.update({ where: { id }, data: dto });
  }
  deleteCategory(id: number) {
    return this.prisma.category.delete({ where: { id } });
  }

  createSubCategory(dto: CreateSubCategoryDto) {
    return this.prisma.subCategory.create({ data: dto });
  }
  listSubCategories() {
    return this.prisma.subCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], include: { Category: true } });
  }
  updateSubCategory(id: number, dto: UpdateSubCategoryDto) {
    return this.prisma.subCategory.update({ where: { id }, data: dto });
  }
  deleteSubCategory(id: number) {
    return this.prisma.subCategory.delete({ where: { id } });
  }

  async createCourse(dto: CreateCourseDto, sub:string) {
    if (dto.visibility === 'ORG_ONLY' && !dto.organizationUuid) {
      throw new BadRequestException('organizationUuid required for ORG_ONLY');
    }

    const now = new Date();
    const publishedAt = dto.status === 'PUBLISHED' ? now : null;

    return this.prisma.course.create({
      data: {
        uuid: randomUUID(),
        title: dto.title,
        slug: dto.slug,
        shortDescription: dto.shortDescription,
        description: dto.description,
        language: dto.language,
        level: dto.level,
        thumbnailUrl: dto.thumbnailUrl,
        bannerUrl: dto.bannerUrl,
        price: new Prisma.Decimal(dto.price ?? 0),
        offerPrice: dto.offerPrice != null ? new Prisma.Decimal(dto.offerPrice) : null,
        categoryId: dto.categoryId,
        subCategoryId: dto.subCategoryId,
        visibility: dto.visibility as any,
        organizationUuid: dto.organizationUuid ?? null,
        status: dto.status as any,
        publishedAt,
        isFeatured: dto.isFeatured ?? false,
        createdByUserUuid:sub
      },
    });
  }

  adminListCourses() {
    return this.prisma.course.findMany({
      where: { deletedAt: null },
      orderBy: { id: 'desc' },
      include: { Category: true, SubCategory: true },
    });
  }

  adminGetCourse(id: number) {
    return this.prisma.course.findFirst({
      where: { id, deletedAt: null },
      include: {
        // OutComes: { orderBy: { sortOrder: 'asc' } },
          // : { orderBy: { sortOrder: 'asc' } },
        CourseHighlight: { orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }] },
        CourseSection: {
          orderBy: { sortOrder: 'asc' },
          include: {
            Lecture: { orderBy: { sortOrder: 'asc' } },
            Quiz: { orderBy: { sortOrder: 'asc' }, include: { QuizQuestion: { include: { QuizOption: true } } } },
          },

        },

      CourseTag: {
        include: { Tag: true },
        orderBy: { id: 'asc' },
      },
        CourseAllowedUser: true,
      },
    });
  }

  async updateCourse(id: number, dto: UpdateCourseDto) {
    if (dto.visibility === 'ORG_ONLY' && !dto.organizationUuid) {
      throw new BadRequestException('organizationUuid required for ORG_ONLY');
    }

    const existing = await this.prisma.course.findFirst({ where: { id, deletedAt: null }, select: { status: true } });
    if (!existing) throw new NotFoundException('Course not found');

    const data: any = {
      ...dto,
      ...(dto.price != null ? { price: new Prisma.Decimal(dto.price) } : {}),
      ...(dto.offerPrice != null ? { offerPrice: new Prisma.Decimal(dto.offerPrice) } : {}),
    };

    // publish timestamp when moving to published
    if (existing.status !== 'PUBLISHED' && dto.status === 'PUBLISHED') {
      data.publishedAt = new Date();
    }

    return this.prisma.course.update({ where: { id }, data });
  }

  softDeleteCourse(id: number) {
    return this.prisma.course.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async setAllowedUsers(courseId: number, csv: string) {
    const uuids = csv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    await this.prisma.$transaction(async (tx) => {
      await tx.courseAllowedUser.deleteMany({ where: { courseId } });
      if (uuids.length > 0) {
        await tx.courseAllowedUser.createMany({
          data: uuids.map((u) => ({ courseId, userUuid: u })),
          skipDuplicates: true,
        });
      }
    });

    return { ok: true, count: uuids.length };
  }



async getQuizzesForSection(user: JwtUser, courseId: number, sectionId: number) {
  const course = await this.prisma.course.findFirst({
    where: { id: courseId, deletedAt: null, status: CourseStatus.PUBLISHED },
    select: { id: true },
  });
  if (!course) throw new NotFoundException('Course not found');

  await this.access.assertCanViewCourse(course.id, user);

  // enrollment check (quiz always locked)
  await this.access.assertEnrolled(course.id, user);

  return this.prisma.quiz.findMany({
    where: { courseId: course.id, sectionId },
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      title: true,
      timeLimitSec: true,
      passMarkPercent: true, // ✅ FIX
      sortOrder: true,
      totalMarks: true,
      gradingMode: true,
    },
  });
}





async getQuizQuestionsForAttempt(
  user: JwtUser,
  courseId: number,
  quizId: number,
  limit = 10, // per attempt
) {
  // 1️⃣ course
  const course = await this.prisma.course.findUnique({
    where: { id: courseId, deletedAt: null },
    select: { id: true },
  });
  if (!course) throw new NotFoundException('Course not found');

  // 2️⃣ enrollment
  const enr = await this.access.assertEnrolled(course.id, user);

  // 3️⃣ quiz
  const quiz = await this.prisma.quiz.findFirst({
    where: { id: quizId, courseId: course.id },
    select: { id: true },
  });
  if (!quiz) throw new NotFoundException('Quiz not found');

  // 4️⃣ already attempted questionIds
  const attempts = await this.prisma.quizAttempt.findMany({
    where: {
      enrollmentId: enr.id,
      quizId,
    },
    select: { answersJson: true },
  });

  const attemptedQuestionIds = new Set<number>();

  for (const a of attempts) {
    if (!a.answersJson) continue;
    try {
      const parsed = JSON.parse(a.answersJson);
      Object.keys(parsed).forEach((qid) =>
        attemptedQuestionIds.add(Number(qid)),
      );
    } catch {}
  }

  // 5️⃣ fetch random unattempted questions
  const questions = await this.prisma.$queryRaw<
    {
      id: number;
      prompt: string;
    }[]
  >`
    SELECT q.id, q.prompt
    FROM "QuizQuestion" q
    WHERE q."quizId" = ${quizId}
    ${
      attemptedQuestionIds.size
        ? Prisma.sql`AND q.id NOT IN (${Prisma.join(
            [...attemptedQuestionIds],
          )})`
        : Prisma.empty
    }
    ORDER BY RANDOM()
    LIMIT ${limit}
  `;

  // 6️⃣ fetch options (NO isCorrect)
  const questionIds = questions.map((q) => q.id);

  const options = await this.prisma.quizOption.findMany({
    where: { questionId: { in: questionIds } },
    select: {
      id: true,
      questionId: true,
      text: true,
    },
  });

  // 7️⃣ merge
  return questions.map((q) => ({
    id: q.id,
    prompt: q.prompt,
    options: options.filter((o) => o.questionId === q.id),
  }));
}
async isQuizCompleted(
  user: JwtUser,
  courseId: number,
  quizId: number,
) {
  const enrollment = await this.prisma.enrollment.findFirst({
    where: { courseId, userUuid: user.sub },
  });
  if (!enrollment) return { completed: false };

  const attempt = await this.prisma.quizAttempt.findFirst({
    where: { enrollmentId: enrollment.id, quizId },
  });

  return { completed: !!attempt };
}

async getQuizForPlay(
  user: JwtUser,
  courseId: number,
  quizId: number,
  limit = 10,
) {
  const enrollment = await this.prisma.enrollment.findFirst({
    where: { courseId, userUuid: user.sub },
  });
  if (!enrollment) throw new ForbiddenException();

  return this.prisma.quizQuestion.findMany({
    where: { quizId },
    take: limit,
    include: {
      QuizOption: {
        select: { id: true, text: true, key: true },
      },
    },
  });
}


// CREATE
 async createCourseHighlight(dto: CreateCourseHighlightDto) {
    // ensure course exists (optional but recommended)
    const exists = await this.prisma.course.findUnique({
      where: { id: dto.courseId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('Course not found');

    return this.prisma.courseHighlight.create({
      data: {
        courseId: dto.courseId,
        type: dto.type as unknown as CourseHighlightType,
        text: dto.text,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
  }

  listCourseHighlights(courseId: number) {
    return this.prisma.courseHighlight.findMany({
      where: { courseId },
      orderBy: [
        { type: 'asc' },
        { sortOrder: 'asc' },
        { id: 'asc' },
      ],
    });
  }

// LIST (course-wise, ordered)
listHighlights(courseId: number) {
  return this.prisma.courseHighlight.findMany({
    where: { courseId },
    orderBy: [
      { type: 'asc' },
      { sortOrder: 'asc' },
      { id: 'asc' },
    ],
  });
}

async updateCourseHighlight(id: number, dto: UpdateCourseHighlightDto) {
    // ensure exists
    const existing = await this.prisma.courseHighlight.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Highlight not found');

    return this.prisma.courseHighlight.update({
      where: { id },
      data: {
        ...(dto.type != null ? { type: dto.type as unknown as CourseHighlightType } : {}),
        ...(dto.text != null ? { text: dto.text } : {}),
        ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
        // updatedAt handled by @updatedAt
      },
    });
  }

  deleteCourseHighlight(id: number) {
    return this.prisma.courseHighlight.delete({ where: { id } });
  }

  // helpful: bulk replace per type (CMS UX)
  async replaceCourseHighlights(courseId: number, type: CourseHighlightType, texts: string[]) {
    if (!Array.isArray(texts)) throw new BadRequestException('texts must be array');

    await this.prisma.$transaction(async (tx) => {
      await tx.courseHighlight.deleteMany({ where: { courseId, type } });

      if (texts.length) {
        await tx.courseHighlight.createMany({
          data: texts.map((t, i) => ({
            courseId,
            type,
            text: t,
            sortOrder: i,
          })),
        });
      }
    });

    return this.listCourseHighlights(courseId);
  }

  async createTag(dto: CreateTagDto) {
  // 1️⃣ name or slug already exists?
  const existing = await this.prisma.tag.findFirst({
    where: {
      OR: [
        { name: dto.name },
        { slug: dto.slug },
      ],
    },
    select: { id: true, name: true, slug: true },
  });

  if (existing) {
    if (existing.slug === dto.slug) {
      throw new BadRequestException('Tag slug already exists');
    }
    if (existing.name === dto.name) {
      throw new BadRequestException('Tag name already exists');
    }
  }

  return this.prisma.tag.create({
    data: {
      name: dto.name,
      slug: dto.slug,
      isActive: dto.isActive ?? true,
    },
  });
}
async updateTag(id: number, dto: UpdateTagDto) {
  const tag = await this.prisma.tag.findUnique({ where: { id } });
  if (!tag) throw new NotFoundException('Tag not found');

  // name duplicate check (ignore self)
  if (dto.name) {
    const existing = await this.prisma.tag.findFirst({
      where: {
        name: dto.name,
        id: { not: id },
      },
      select: { id: true },
    });

    if (existing) {
      throw new BadRequestException('Tag name already exists');
    }
  }

  return this.prisma.tag.update({
    where: { id },
    data: {
      ...(dto.name && { name: dto.name }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
    },
  });
}
ListTag() {
  return this.prisma.tag.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });
}

async getCourseTags(courseId: number) {
  return this.prisma.courseTag.findMany({
    where: { courseId },
    include: {
      Tag: {
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
}

   async setCourseTags(courseId: number, dto: SetCourseTagsDto) {
  // 1️⃣ course exists?
  const course = await this.prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    select: { id: true },
  });
  if (!course) throw new NotFoundException('Course not found');

  // 2️⃣ tagIds empty allowed (means clear tags)
  if (!dto.tagIds || dto.tagIds.length === 0) {
    await this.prisma.courseTag.deleteMany({ where: { courseId } });
    return [];
  }

  // 3️⃣ validate tag ids
  const validTags = await this.prisma.tag.findMany({
    where: {
      id: { in: dto.tagIds },
      isActive: true,
    },
    select: { id: true },
  });

  if (validTags.length !== dto.tagIds.length) {
    throw new BadRequestException('One or more tags are invalid or inactive');
  }

  // 4️⃣ transaction (replace)
  await this.prisma.$transaction(async (tx) => {
    await tx.courseTag.deleteMany({
      where: { courseId },
    });

    await tx.courseTag.createMany({
      data: dto.tagIds.map((tagId) => ({
        courseId,
        tagId,
      })),
      skipDuplicates: true,
    });
  });

  return this.getCourseTags(courseId);
}



// ...

// ---------------------------
// ADMIN CONTENT BUILDER
// ---------------------------

// SECTION
async createSection(dto: CreateSectionDto) {
  const course = await this.prisma.course.findUnique({
    where: { id: dto.courseId },
    select: { id: true, deletedAt: true },
  });
  if (!course || course.deletedAt) throw new NotFoundException('Course not found');

  return this.prisma.courseSection.create({
    data: {
      title: dto.title,
      sortOrder: dto.sortOrder ?? 0,
      Course: { connect: { id: dto.courseId } },
      duration: dto.duration ?? 0,
      lectureCount: dto.lectureCount ?? 0,
    },
  });
}

async updateSection(id: number, dto: UpdateSectionDto) {
  const existing = await this.prisma.courseSection.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new NotFoundException('Section not found');

  return this.prisma.courseSection.update({
    where: { id },
    data: {
      ...(dto.title != null ? { title: dto.title } : {}),
      ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
      ...(dto.duration != null ? { duration: dto.duration } : {}),
      ... (dto.lectureCount != null ? { lectureCount: dto.lectureCount } : {}),
    },
  });
}

async deleteSection(id: number) {
  // optional: cascade delete is via FK? If not, delete children first
  const existing = await this.prisma.courseSection.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new NotFoundException('Section not found');

  return this.prisma.courseSection.delete({ where: { id } });
}

// LECTURE
async createLecture(dto: CreateLectureDto) {
  // validate course
  const course = await this.prisma.course.findUnique({ where: { id: dto.courseId }, select: { id: true, deletedAt: true } });
  if (!course || course.deletedAt) throw new NotFoundException('Course not found');

  // validate section belongs to course
  const section = await this.prisma.courseSection.findFirst({
    where: { id: dto.sectionId, courseId: dto.courseId },
    select: { id: true },
  });
  if (!section) throw new BadRequestException('Section does not belong to the course');

  // content validation
  if (dto.contentType === 'VIDEO' || dto.contentType === 'PDF' || dto.contentType === 'EMBED') {
    if (!dto.contentUrl) throw new BadRequestException('contentUrl required for this contentType');
  }
  if (dto.contentType === 'ARTICLE') {
    if (!dto.articleHtml) throw new BadRequestException('articleHtml required for ARTICLE');
  }

  return this.prisma.lecture.create({
    data: {
      title: dto.title,
      contentType: dto.contentType ?? 'VIDEO',
      contentUrl: dto.contentUrl ?? null,
      articleHtml: dto.articleHtml ?? null,
      durationSec: dto.durationSec ?? 0,
      isPreview: dto.isPreview ?? false,
      sortOrder: dto.sortOrder ?? 0,

      Course: { connect: { id: dto.courseId } },
      CourseSection: { connect: { id: dto.sectionId } },
    },
  });
}

async updateLecture(id: number, dto: UpdateLectureDto) {
  const existing = await this.prisma.lecture.findUnique({
    where: { id },
    select: { id: true, courseId: true, sectionId: true },
  });
  if (!existing) throw new NotFoundException('Lecture not found');

  // if moving sectionId, validate same course
  if (dto.sectionId != null) {
    const ok = await this.prisma.courseSection.findFirst({
      where: { id: dto.sectionId, courseId: existing.courseId },
      select: { id: true },
    });
    if (!ok) throw new BadRequestException('Target section does not belong to the same course');
  }

  // validate content consistency if contentType changes
  const contentType = dto.contentType;
  if (contentType === 'VIDEO' || contentType === 'PDF' || contentType === 'EMBED') {
    if (dto.contentUrl === '') throw new BadRequestException('contentUrl cannot be empty');
  }
  if (contentType === 'ARTICLE') {
    if (dto.articleHtml === '') throw new BadRequestException('articleHtml cannot be empty');
  }

  return this.prisma.lecture.update({
    where: { id },
    data: {
      ...(dto.title != null ? { title: dto.title } : {}),
      ...(dto.contentType != null ? { contentType: dto.contentType } : {}),
      ...(dto.contentUrl !== undefined ? { contentUrl: dto.contentUrl } : {}),
      ...(dto.articleHtml !== undefined ? { articleHtml: dto.articleHtml } : {}),
      ...(dto.durationSec != null ? { durationSec: dto.durationSec } : {}),
      ...(dto.isPreview != null ? { isPreview: dto.isPreview } : {}),
      ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
      ...(dto.sectionId != null ? { CourseSection: { connect: { id: dto.sectionId } } } : {}),
    },
  });
}

async deleteLecture(id: number) {
  const existing = await this.prisma.lecture.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new NotFoundException('Lecture not found');

  return this.prisma.lecture.delete({ where: { id } });
}

 // -----------------------
  // Quizzes (Admin Builder)
  // -----------------------


  async createQuiz(dto: CreateQuizDto) {
    // validate course + section match
    const section = await this.prisma.courseSection.findFirst({
      where: { id: dto.sectionId, courseId: dto.courseId },
      select: { id: true },
    });
    if (!section) throw new BadRequestException('Invalid sectionId for the given courseId');

    return this.prisma.quiz.create({
      data: {
        courseId: dto.courseId,
        sectionId: dto.sectionId,
        title: dto.title,
        timeLimitSec: dto.timeLimitSec ?? null,
        sortOrder: dto.sortOrder ?? 0,
        gradingMode: (dto.gradingMode as any) ?? 'LAST_SCORE',
        passMarkPercent: dto.passMarkPercent ?? 60,
        totalMarks: 0,
      } satisfies Prisma.QuizUncheckedCreateInput,
    });
  }

  async adminGetQuizById(id: number) {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id },
      include: {
        QuizQuestion: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          include: {
            QuizOption: { orderBy: { id: 'asc' } },
          },
        },
      },
    });

    if (!quiz) throw new NotFoundException('Quiz not found');
    return quiz;
  }

  async updateQuiz(id: number, dto: UpdateQuizDto) {
    const quiz = await this.prisma.quiz.findUnique({ where: { id }, select: { id: true } });
    if (!quiz) throw new NotFoundException('Quiz not found');

    return this.prisma.quiz.update({
      where: { id },
      data: {
        ...(dto.title != null ? { title: dto.title } : {}),
        ...(dto.timeLimitSec !== undefined ? { timeLimitSec: dto.timeLimitSec } : {}),
        ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.gradingMode != null ? { gradingMode: dto.gradingMode as any } : {}),
        ...(dto.passMarkPercent != null ? { passMarkPercent: dto.passMarkPercent } : {}),
      },
    });
  }

  async deleteQuiz(id: number) {
    const quiz = await this.prisma.quiz.findUnique({ where: { id }, select: { id: true } });
    if (!quiz) throw new NotFoundException('Quiz not found');

    // Cascades: QuizQuestion/Option has onDelete: Cascade in schema (as you shared)
    return this.prisma.quiz.delete({ where: { id } });
  }

  // =======================
  // ADMIN: QUESTION CRUD
  // =======================

  async createQuestion(dto: CreateQuestionDto) {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id: dto.quizId },
      select: { id: true },
    });
    if (!quiz) throw new NotFoundException('Quiz not found');

    const created = await this.prisma.quizQuestion.create({
      data: {
        quizId: dto.quizId,
        prompt: dto.prompt,
        type: dto.type as any,
        marks: dto.marks ?? 1,
        sortOrder: dto.sortOrder ?? 0,
      } satisfies Prisma.QuizQuestionUncheckedCreateInput,
    });

    await this.recomputeQuizTotalMarks(dto.quizId);
    return created;
  }

  async adminGetQuestionById(id: number) {
    const q = await this.prisma.quizQuestion.findUnique({
      where: { id },
      include: { QuizOption: { orderBy: { id: 'asc' } } },
    });
    if (!q) throw new NotFoundException('Question not found');
    return q;
  }

  async updateQuestion(id: number, dto: UpdateQuestionDto) {
    const q = await this.prisma.quizQuestion.findUnique({
      where: { id },
      select: { id: true, quizId: true, type: true },
    });
    if (!q) throw new NotFoundException('Question not found');

    const updated = await this.prisma.quizQuestion.update({
      where: { id },
      data: {
        ...(dto.prompt != null ? { prompt: dto.prompt } : {}),
        ...(dto.type != null ? { type: dto.type as any } : {}),
        ...(dto.marks != null ? { marks: dto.marks } : {}),
        ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
      },
    });

    await this.recomputeQuizTotalMarks(q.quizId);
    return updated;
  }

  async deleteQuestion(id: number) {
    const q = await this.prisma.quizQuestion.findUnique({
      where: { id },
      select: { id: true, quizId: true },
    });
    if (!q) throw new NotFoundException('Question not found');

    const deleted = await this.prisma.quizQuestion.delete({ where: { id } });
    await this.recomputeQuizTotalMarks(q.quizId);
    return deleted;
  }

  // =======================
  // ADMIN: OPTION CRUD
  // =======================

  async createOption(dto: CreateOptionDto) {
    const q = await this.prisma.quizQuestion.findUnique({
      where: { id: dto.questionId },
      select: { id: true, type: true },
    });
    if (!q) throw new NotFoundException('Question not found');

    // TRUE_FALSE: key required
    if (q.type === 'TRUE_FALSE' && !dto.key) {
      throw new BadRequestException('TRUE_FALSE প্রশ্নে option key (TRUE/FALSE) দিতে হবে');
    }

    // optional: TRUE_FALSE enforce exactly 2 options (TRUE/FALSE)
    // (keep simple: not enforced here)

    return this.prisma.quizOption.create({
      data: {
        questionId: dto.questionId,
        text: dto.text,
        isCorrect: dto.isCorrect ?? false,
        key: dto.key ? (dto.key as any) : null,
      } satisfies Prisma.QuizOptionUncheckedCreateInput,
    });
  }

  async updateOption(id: number, dto: UpdateOptionDto) {
    const opt = await this.prisma.quizOption.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!opt) throw new NotFoundException('Option not found');

    return this.prisma.quizOption.update({
      where: { id },
      data: {
        ...(dto.text != null ? { text: dto.text } : {}),
        ...(dto.isCorrect != null ? { isCorrect: dto.isCorrect } : {}),
        ...(dto.key !== undefined ? { key: dto.key ? (dto.key as any) : null } : {}),
      },
    });
  }

  async deleteOption(id: number) {
    const opt = await this.prisma.quizOption.findUnique({ where: { id }, select: { id: true, questionId: true } });
    if (!opt) throw new NotFoundException('Option not found');

    return this.prisma.quizOption.delete({ where: { id } });
  }

  // =======================
  // HELPERS
  // =======================

  async recomputeQuizTotalMarks(quizId: number) {
    const qs = await this.prisma.quizQuestion.findMany({
      where: { quizId },
      select: { marks: true },
    });

    const totalMarks = qs.reduce((s, q) => s + (q.marks ?? 0), 0);

    await this.prisma.quiz.update({
      where: { id: quizId },
      data: { totalMarks },
    });

    return { ok: true, quizId, totalMarks };
  }





async getSectionById(sectionId: number) {
  const section = await this.prisma.courseSection.findUnique({
    where: { id: sectionId },
    include: {
      Lecture: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          title: true,
          contentType: true,
          durationSec: true,
          isPreview: true,
          sortOrder: true,
        },
      },
      Quiz: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          title: true,
          timeLimitSec: true,
          passMarkPercent: true, // ✅ FIX
          sortOrder: true,
          _count: { select: { QuizQuestion: true } },
        },
      },
    },
  });

  if (!section) throw new NotFoundException('Section not found');
  return section;
}


async answerQuizQuestion(
  user: JwtUser,
  courseId: number,
  quizId: number,
  questionId: number,
  dto: AnswerQuizQuestionDto,
) {
  const enrollment = await this.prisma.enrollment.findFirst({
    where: { courseId, userUuid: user.sub }, // ✅ FIX
    select: { id: true },
  });
  if (!enrollment) throw new ForbiddenException('Not enrolled');

  const question = await this.prisma.quizQuestion.findUnique({
    where: { id: questionId },
    include: { QuizOption: true, Quiz: { select: { id: true, courseId: true } } },
  });
  if (!question) throw new NotFoundException('Question not found');
  if (question.quizId !== quizId) throw new BadRequestException('Invalid question for quiz');
  if (question.Quiz.courseId !== courseId) throw new ForbiddenException('Quiz not in this course');

  const selected = [...new Set(dto.selectedOptionIds)].sort((a, b) => a - b);
  const correct = question.QuizOption
    .filter((o) => o.isCorrect)
    .map((o) => o.id)
    .sort((a, b) => a - b);

  const isCorrect = selected.length === correct.length && selected.every((v, i) => v === correct[i]);
  const marksObtained = isCorrect ? (question.marks ?? 1) : 0;

  await this.prisma.quizQuestionAttempt.upsert({
    where: {
      enrollmentId_questionId: {
        enrollmentId: enrollment.id,
        questionId,
      },
    },
    create: {
      selectedOptionIds: selected,
      isCorrect,
      marksObtained,
      Enrollment: { connect: { id: enrollment.id } }, // ✅ FIX typing
      Quiz: { connect: { id: quizId } },              // ✅ FIX typing
      QuizQuestion: { connect: { id: questionId } },  // ✅ FIX typing
    },
    update: {
      selectedOptionIds: selected,
      isCorrect,
      marksObtained,
      updatedAt: new Date(),
    },
    select: { id: true, questionId: true, isCorrect: true, marksObtained: true, answeredAt: true, updatedAt: true },
  });

  return { questionId, isCorrect, marksObtained };
}
async curriculumForUser(user: JwtUser, courseId: number) {
  const course = await this.prisma.course.findUnique({
    where: { id: courseId, deletedAt: null, status: CourseStatus.PUBLISHED },
    select: { id: true },
  });
  if (!course) throw new NotFoundException('Course not found');

  await this.access.assertCanViewCourse(course.id, user);
  const enr = await this.access.assertEnrolled(course.id, user);

  const sections = await this.prisma.courseSection.findMany({
    where: { courseId: course.id },
    orderBy: { sortOrder: 'asc' },
    include: {
      Lecture: {
        orderBy: { sortOrder: 'asc' },
        select: { id: true, title: true, durationSec: true, isPreview: true, contentType: true },
      },
      Quiz: {
        orderBy: { sortOrder: 'asc' },
        select: { id: true, title: true, timeLimitSec: true, passMarkPercent: true },
      },
    },
  });

  return { enrollment: enr, sections };
}
async getQuizResult(user: JwtUser, courseId: number, quizId: number) {
  // ✅ enrollment check
  const enrollment = await this.prisma.enrollment.findFirst({
    where: { courseId, userUuid: user.sub },
    select: { id: true },
  });
  if (!enrollment) throw new ForbiddenException('Not enrolled');

  // ✅ quiz belongs to course
  const quiz = await this.prisma.quiz.findFirst({
    where: { id: quizId, courseId },
    select: {
      id: true,
      title: true,
      passMarkPercent: true,
      totalMarks: true,
      gradingMode: true,
      timeLimitSec: true,
      sectionId: true,
    },
  });
  if (!quiz) throw new NotFoundException('Quiz not found');

  // ✅ latest attempt (or best attempt depending on gradingMode)
  // For now: LAST_SCORE => latest; BEST_SCORE => max scorePercent then latest
  const attempt =
    quiz.gradingMode === 'BEST_SCORE'
      ? await this.prisma.quizAttempt.findFirst({
          where: { enrollmentId: enrollment.id, quizId },
          orderBy: [{ scorePercent: 'desc' }, { submittedAt: 'desc' }],
        })
      : await this.prisma.quizAttempt.findFirst({
          where: { enrollmentId: enrollment.id, quizId },
          orderBy: { submittedAt: 'desc' },
        });

  if (!attempt) {
    return { completed: false };
  }

  // ✅ attempts per-question (stored as QuizQuestionAttempt)
  const qAttempts = await this.prisma.quizQuestionAttempt.findMany({
    where: { enrollmentId: enrollment.id, quizId },
    orderBy: { answeredAt: 'asc' },
    select: {
      questionId: true,
      selectedOptionIds: true,
      isCorrect: true,
      marksObtained: true,
      answeredAt: true,
      updatedAt: true,
      QuizQuestion: {
        select: {
          id: true,
          prompt: true,
          type: true,
          marks: true,
          sortOrder: true,
          QuizOption: {
            select: { id: true, text: true, key: true, isCorrect: true }, // ✅ for review page
            orderBy: { id: 'asc' },
          },
        },
      },
    },
  });

  // ✅ Normalize response for frontend
  const questions = qAttempts
    .sort((a, b) => (a.QuizQuestion.sortOrder ?? 0) - (b.QuizQuestion.sortOrder ?? 0))
    .map((a) => ({
      questionId: a.questionId,
      prompt: a.QuizQuestion.prompt,
      type: a.QuizQuestion.type,
      marks: a.QuizQuestion.marks,
      marksObtained: a.marksObtained,
      isCorrect: a.isCorrect,
      selectedOptionIds: a.selectedOptionIds,
      options: a.QuizQuestion.QuizOption.map((o) => ({
        id: o.id,
        text: o.text,
        key: o.key,
        isCorrect: o.isCorrect, // ✅ show correct option on result page
      })),
      answeredAt: a.answeredAt,
      updatedAt: a.updatedAt,
    }));

  // ✅ Calculate summary from stored attempt (source of truth)
  return {
    completed: true,
    quiz: {
      id: quiz.id,
      title: quiz.title,
      sectionId: quiz.sectionId,
      passMarkPercent: quiz.passMarkPercent,
      totalMarks: quiz.totalMarks,
      gradingMode: quiz.gradingMode,
      timeLimitSec: quiz.timeLimitSec,
    },
    attempt: {
      id: attempt.id,
      submittedAt: attempt.submittedAt,
      obtainedMarks: attempt.obtainedMarks,
      totalMarks: attempt.totalMarks,
      totalQuestions: attempt.totalQuestions,
      scorePercent: attempt.scorePercent,
      isPassed: attempt.isPassed,
      correctCount: attempt.correctCount,
      wrongCount: attempt.wrongCount,
    },
    questions,
  };
}


async getCourseProgressForUser(user: JwtUser, courseId: number) {
  // 1️⃣ enrollment check
  const enrollment = await this.prisma.enrollment.findFirst({
    where: { courseId, userUuid: user.sub },
    select: { id: true },
  });
  if (!enrollment) throw new ForbiddenException('Not enrolled');

  // 2️⃣ all lecture progress
  const progress = await this.prisma.lectureProgress.findMany({
    where: { enrollmentId: enrollment.id },
    include: {
      Lecture: {
        select: {
          id: true,
          title: true,
          sectionId: true,
          sortOrder: true,
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  // 3️⃣ completed lectures
  const completedLectureIds = progress
    .filter((p) => p.isCompleted)
    .map((p) => p.lectureId);

  // 4️⃣ last in-progress lecture (resume point)
  const lastSeen = progress.find(
    (p) => !p.isCompleted && p.lastPositionSec > 0,
  );

  // 5️⃣ fallback → last completed lecture
  const lastCompleted = progress.find((p) => p.isCompleted);

  // 6️⃣ decide landing lecture
  const resumeLecture =
    lastSeen ??
    lastCompleted ??
    null;

  return {
    enrollmentId: enrollment.id,

    completedLectureIds,

    resume: resumeLecture
      ? {
          lectureId: resumeLecture.lectureId,
          sectionId: resumeLecture.Lecture.sectionId,
          lastPositionSec: resumeLecture.lastPositionSec,
        }
      : null,

    summary: {
      totalCompleted: completedLectureIds.length,
      lastUpdatedAt: resumeLecture?.updatedAt ?? null,
    },
  };
}
async curriculumWithProgressForUser(
  user: JwtUser,
  courseId: number,
) {
  // 1️⃣ course check
  const course = await this.prisma.course.findFirst({
    where: { id: courseId, deletedAt: null, status: CourseStatus.PUBLISHED },
    select: { id: true },
  });
  if (!course) throw new NotFoundException('Course not found');

  // 2️⃣ enrollment
  const enrollment = await this.prisma.enrollment.findFirst({
    where: { courseId, userUuid: user.sub },
    select: { id: true },
  });
  if (!enrollment) throw new ForbiddenException('Not enrolled');

  // 3️⃣ curriculum (sections + lectures + quizzes)
  const sections = await this.prisma.courseSection.findMany({
    where: { courseId },
    orderBy: { sortOrder: 'asc' },
    include: {
      Lecture: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          title: true,
          durationSec: true,
          sortOrder: true,
          contentType: true,
        },
      },
      Quiz: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          title: true,
          passMarkPercent: true,
        },
      },
    },
  });

  // 4️⃣ lecture progress
  const lectureProgress = await this.prisma.lectureProgress.findMany({
    where: { enrollmentId: enrollment.id },
    orderBy: { updatedAt: 'desc' },
  });

  const progressMap = new Map<
    number,
    { isCompleted: boolean; lastPositionSec: number; updatedAt: Date }
  >();

  lectureProgress.forEach((p) => {
    progressMap.set(p.lectureId, {
      isCompleted: p.isCompleted,
      lastPositionSec: p.lastPositionSec,
      updatedAt: p.updatedAt,
    });
  });

  // 5️⃣ quiz attempt summary
  const quizAttempts = await this.prisma.quizAttempt.findMany({
    where: { enrollmentId: enrollment.id },
    orderBy: { submittedAt: 'desc' },
  });

  const quizMap = new Map<number, typeof quizAttempts[number]>();
  quizAttempts.forEach((a) => {
    if (!quizMap.has(a.quizId)) quizMap.set(a.quizId, a);
  });

  // 6️⃣ build response
  let resumeLecture: any = null;
  let nextUpLecture: any = null;

  const formattedSections = sections.map((section) => {
    let completedLectures = 0;

    const lectures = section.Lecture.map((lec) => {
      const p = progressMap.get(lec.id);

      let status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' = 'NOT_STARTED';

      if (p?.isCompleted) status = 'COMPLETED';
      else if (p && p.lastPositionSec > 0) status = 'IN_PROGRESS';

      if (!resumeLecture && status === 'IN_PROGRESS') {
        resumeLecture = {
          lectureId: lec.id,
          sectionId: section.id,
          lastPositionSec: p!.lastPositionSec,
         contentType: lec.contentType

        };
      }

      if (status === 'COMPLETED') completedLectures++;

      return {
        lectureId: lec.id,
        title: lec.title,
        durationSec: lec.durationSec,
        status,
        lastPositionSec: p?.lastPositionSec ?? 0,
        contentType: lec.contentType

      };
    });

    return {
      sectionId: section.id,
      title: section.title,
      sortOrder: section.sortOrder,
      stats: {
        completedLectures,
        totalLectures: section.Lecture.length,
        percent:
          section.Lecture.length === 0
            ? 0
            : Math.floor((completedLectures / section.Lecture.length) * 100),
      },
      lectures,
      quizzes: section.Quiz.map((q) => {
        const attempt = quizMap.get(q.id);
        return {
          quizId: q.id,
          title: q.title,
          status: attempt ? 'COMPLETED' : 'NOT_SUBMITTED',
          scorePercent: attempt?.scorePercent ?? null,
          isPassed: attempt?.isPassed ?? null,
        };
      }),
    };
  });

  // 7️⃣ fallback resume → last completed lecture
  if (!resumeLecture) {
    const lastCompleted = lectureProgress.find((p) => p.isCompleted);
    if (lastCompleted) {
      resumeLecture = {
        lectureId: lastCompleted.lectureId,
        sectionId: null,
        lastPositionSec: 0,
      };
    }
  }

  // 8️⃣ nextUp logic
  if (resumeLecture) {
    nextUpLecture = resumeLecture;
  }

  // 9️⃣ global stats
  const totalLectures = formattedSections.reduce(
    (s, sec) => s + sec.stats.totalLectures,
    0,
  );
  const completedLectures = formattedSections.reduce(
    (s, sec) => s + sec.stats.completedLectures,
    0,
  );

  return {
    courseId,
    enrollmentId: enrollment.id,
    resume: resumeLecture,
    nextUp: nextUpLecture,
    progress: {
      completedLectures,
      totalLectures,
      percent:
        totalLectures === 0
          ? 0
          : Math.floor((completedLectures / totalLectures) * 100),
    },
    sections: formattedSections,
  };
}

async meCourseSummary(user: JwtUser) {
  const grouped = await this.prisma.enrollment.groupBy({
    by: ['status'],
    where: { userUuid: user.sub },
    _count: { _all: true },
  });

  const map = new Map<EnrollmentStatus, number>();
  grouped.forEach((g) => map.set(g.status, g._count._all));

  const notStarted = map.get(EnrollmentStatus.NOT_STARTED) ?? 0;
  const running = map.get(EnrollmentStatus.ACTIVE) ?? 0;
  const completed = map.get(EnrollmentStatus.COMPLETED) ?? 0;

  return {
    enrolled: notStarted + running + completed,
    completed,
    running,
    notStarted, // optional
  };
}
private async computeCertificateStats(enrollmentId: number, courseId: number) {
  // total watched seconds (sum of lastPositionSec)
  const watchAgg = await this.prisma.lectureProgress.aggregate({
    where: {
      enrollmentId,
      Lecture: { courseId },
    },
    _sum: { lastPositionSec: true },
  });

  const totalWatchSec = Number(watchAgg._sum.lastPositionSec ?? 0);

  // optional: total course lecture duration
  const durationAgg = await this.prisma.lecture.aggregate({
    where: { courseId },
    _sum: { durationSec: true },
    _count: { _all: true },
  });

  const totalLectureDurationSec = Number(durationAgg._sum.durationSec ?? 0);
  const totalLectures = durationAgg._count._all;

  // quiz result: BEST_SCORE (highest scorePercent) – most useful for certificate
  const bestAttempt = await this.prisma.quizAttempt.findFirst({
    where: { enrollmentId },
    orderBy: [{ scorePercent: 'desc' }, { submittedAt: 'desc' }],
    select: {
      id: true,
      scorePercent: true,
      obtainedMarks: true,
      totalMarks: true,
      totalQuestions: true,
      correctCount: true,
      wrongCount: true,
      submittedAt: true,
      isPassed: true,
    },
  });

  return {
    totalWatchSec,
    totalLectureDurationSec,
    totalLectures,
    bestQuizAttempt: bestAttempt ?? null,
  };
}


async publicCategories(includeSub = false) {
  if (!includeSub) {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        sortOrder: true,
      },
    });
  }
console.log("sub")
  return this.prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      name: true,
      slug: true,
      sortOrder: true,
      SubCategory: {
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          name: true,
          slug: true,
          categoryId: true,
          sortOrder: true,
        },
      },
    },
  });
}

async publicSubCategories(categoryId?: number) {
  return this.prisma.subCategory.findMany({
    where: {
      isActive: true,
      ...(categoryId !== undefined ? { categoryId } : {}),
      Category: { isActive: true }, // safety
    },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      categoryId: true,
      name: true,
      slug: true,
      sortOrder: true,
      Category: { select: { id: true, name: true, slug: true } },
    },
  });
}

}
