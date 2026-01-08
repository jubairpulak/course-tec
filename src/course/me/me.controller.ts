import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { ReqUser } from '../../common/decorators/req-user.decorator';
import { JwtUser } from '../../common/auth/jwt-user.type';
import { CourseService } from '../course.service';

import {
  EnrollDto,
  QuizPlayQueryDto,
  SubmitQuizDto,
  SubmitReviewDto,
  UpdateProgressDto,
   // ✅ add this in dto/me.dto.ts
} from './dto/me.dto';
import { AnswerQuizQuestionDto } from './dto/quiz.dto';

@ApiTags('Me (User)')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('me/courses')
export class MeController {
  constructor(private readonly courses: CourseService) {}

  @Post('enroll')
  enroll(@ReqUser() user: JwtUser, @Body() dto: EnrollDto) {
    return this.courses.enroll(user, dto.courseId);
  }


@Get('summary')
@ApiOkResponse({
  description: 'Dashboard summary: enrolled/completed/running counts',
})
getMyCourseSummary(@ReqUser() user: JwtUser) {
  return this.courses.meCourseSummary(user);
}
  @Get()
  myCourses(
    @ReqUser() user: JwtUser,
    @Query('status') status?: 'NOT_STARTED' | 'ACTIVE' | 'COMPLETED',
  ) {
    return this.courses.myCourses(user, status);
  }

  @Get(':courseId/curriculum')
  curriculum(@ReqUser() user: JwtUser, @Param('courseId') courseId: number) {
    return this.courses.curriculumForUser(user, Number(courseId));
  }

  @Get(':courseId/lectures/:lectureId')
  lecture(
    @ReqUser() user: JwtUser,
    @Param('courseId') courseId: number,
    @Param('lectureId') lectureId: string,
  ) {
    return this.courses.getLectureForUser(user, Number(courseId), Number(lectureId));
  }

  @Patch(':courseId/progress')
  updateProgress(
    @ReqUser() user: JwtUser,
    @Param('courseId') courseId: number,
    @Body() dto: UpdateProgressDto,
  ) {
    return this.courses.updateProgress(user, Number(courseId), dto);
  }

  // -----------------------
  // Quizzes (ID based)
  // -----------------------

  @Get(':courseId/sections/:sectionId/quizzes')
  @ApiParam({ name: 'courseId', type: Number })
  @ApiParam({ name: 'sectionId', type: Number })
  getSectionQuizzes(
    @ReqUser() user: JwtUser,
    @Param('courseId') courseId: number,
    @Param('sectionId') sectionId: string,
  ) {
    return this.courses.getQuizzesForSection(user, Number(courseId), Number(sectionId));
  }

  // If you still want “play mode” random/unattempted fetching
  @Get(':courseId/quizzes/:quizId')
  @ApiParam({ name: 'courseId', type: Number })
  @ApiParam({ name: 'quizId', type: Number })
  @ApiOkResponse({ description: 'Quiz questions with options (without correctness)' })
  getQuizForPlay(
    @ReqUser() user: JwtUser,
    @Param('courseId') courseId: number,
    @Param('quizId') quizId: string,
    @Query() q: QuizPlayQueryDto,
  ) {
    return this.courses.getQuizForPlay(user, Number(courseId), Number(quizId), q.limit ?? 10);
  }

  // Optional: fetch all questions for attempt (no correctness)
  @Get(':courseId/quizzes/:quizId/questions')
  @ApiParam({ name: 'courseId', type: Number })
  @ApiParam({ name: 'quizId', type: Number })
  getQuizQuestions(
    @ReqUser() user: JwtUser,
    @Param('courseId') courseId: number,
    @Param('quizId') quizId: string,
  ) {
    return this.courses.getQuizQuestionsForAttempt(user, Number(courseId), Number(quizId));
  }

  // ✅ NEW: one-by-one submit → immediate correct/incorrect
  @Post(':courseId/quizzes/:quizId/questions/:questionId/answer')
  @ApiParam({ name: 'courseId', type: Number })
  @ApiParam({ name: 'quizId', type: Number })
  @ApiParam({ name: 'questionId', type: Number })
  @ApiOkResponse({ description: 'Instant result: isCorrect + marksObtained' })
  answerQuestion(
    @ReqUser() user: JwtUser,
    @Param('courseId') courseId: number,
    @Param('quizId') quizId: string,
    @Param('questionId') questionId: string,
    @Body() dto: AnswerQuizQuestionDto,
  ) {
    return this.courses.answerQuizQuestion(user, Number(courseId), Number(quizId), Number(questionId), dto);
  }

  // ✅ FINAL submit quiz (creates QuizAttempt)
  @Post(':courseId/quizzes/:quizId/submit')
  @ApiParam({ name: 'courseId', type: Number })
  @ApiParam({ name: 'quizId', type: Number })
  submitQuiz(
    @ReqUser() user: JwtUser,
    @Param('courseId') courseId: number,
    @Param('quizId') quizId: string,
    @Body() dto: SubmitQuizDto,
  ) {
    return this.courses.submitQuiz(user, Number(courseId), Number(quizId), dto);
  }

  @Get(':courseId/quizzes/:quizId/status')
  @ApiParam({ name: 'courseId', type: Number })
  @ApiParam({ name: 'quizId', type: Number })
  quizStatus(
    @ReqUser() user: JwtUser,
    @Param('courseId') courseId: number,
    @Param('quizId') quizId: string,
  ) {
    return this.courses.isQuizCompleted(user, Number(courseId), Number(quizId));
  }

  // -----------------------
  // Review / Certificate (id based)
  // -----------------------
  @Post(':courseId/review')
  review(@ReqUser() user: JwtUser, @Param('courseId') courseId: number, @Body() dto: SubmitReviewDto, @Req() req) {
    const authToken = req.headers['authorization']; // "Bearer xxx"

    return this.courses.submitReview(user, Number(courseId), dto, authToken);
  }

  @Get(':courseId/certificate')
  certificate(@ReqUser() user: JwtUser, @Param('courseId') courseId: number, @Req() req) {
    console.log("hello jp")
        const authToken = req.headers['authorization']; // "Bearer xxx"
console.log('Auth Token:', authToken);
    return this.courses.getCertificate(user, Number(courseId), authToken);
  }

  @Get(':courseId/quizzes/:quizId/result')
@ApiParam({ name: 'courseId', type: Number })
@ApiParam({ name: 'quizId', type: Number })
@ApiOkResponse({ description: 'Quiz submitted result (latest attempt) with per-question review' })
getQuizResult(
  @ReqUser() user: JwtUser,
  @Param('courseId') courseId: string,
  @Param('quizId') quizId: string,
) {
  return this.courses.getQuizResult(user, Number(courseId), Number(quizId));
}


@Get(':courseId/progress')
@ApiParam({ name: 'courseId', type: Number })
@ApiOkResponse({
  description: 'Course progress: completed lectures + resume position',
})
getCourseProgress(
  @ReqUser() user: JwtUser,
  @Param('courseId') courseId: string,
) {
  return this.courses.getCourseProgressForUser(
    user,
    Number(courseId),
  );
}

@Get(':courseId/curriculum-with-progress')
@ApiParam({ name: 'courseId', type: Number })
@ApiOkResponse({
  description: 'Curriculum with lecture & section progress (resume supported)',
})
getCurriculumWithProgress(
  @ReqUser() user: JwtUser,
  @Param('courseId') courseId: string,
) {
  return this.courses.curriculumWithProgressForUser(
    user,
    Number(courseId),
  );
}



}
