// src/course/admin/admin.controller.ts
import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards,   Request as ReqDeco } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { Roles } from '../../common/auth/roles.decorator';
import { CourseService } from '../course.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import { CreateSubCategoryDto, UpdateSubCategoryDto } from './dto/subcategory.dto';
import { CreateCourseDto, SetAllowedUsersDto, SetCourseTagsDto, UpdateCourseDto } from './dto/course.dto';
import type { AuthenticatedRequest } from 'passport';
import { CreateCourseHighlightDto, UpdateCourseHighlightDto } from './dto/course-highlight.dto';
import { CreateTagDto } from './dto/tag.dto';

type JwtUser = { sub: string; email?: string; roles?: string[]; tenantId?: string };

@ApiTags('Admin')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
// @Roles('ADMIN') // change to your actual admin role string
@Controller('admin')
export class AdminController {
  constructor(private readonly courses: CourseService) {}

  // Category CRUD
  @Post('categories') createCategory(@Body() dto: CreateCategoryDto) { return this.courses.createCategory(dto); }
  @Get('categories') listCategories() { return this.courses.listCategories(); }
  @Patch('categories/:id') updateCategory(@Param('id') id: string, @Body() dto: UpdateCategoryDto) { return this.courses.updateCategory(Number(id), dto); }
  @Delete('categories/:id') deleteCategory(@Param('id') id: string) { return this.courses.deleteCategory(Number(id)); }

  // SubCategory CRUD
  @Post('subcategories') createSub(@Body() dto: CreateSubCategoryDto) { return this.courses.createSubCategory(dto); }
  @Get('subcategories') listSub() { return this.courses.listSubCategories(); }
  @Patch('subcategories/:id') updateSub(@Param('id') id: string, @Body() dto: UpdateSubCategoryDto) { return this.courses.updateSubCategory(Number(id), dto); }
  @Delete('subcategories/:id') deleteSub(@Param('id') id: string) { return this.courses.deleteSubCategory(Number(id)); }

  // Course CRUD
  @Post('courses') createCourse(@ReqDeco() req: AuthenticatedRequest, @Body() dto: CreateCourseDto) {
        const user = req.user as JwtUser;

    return this.courses.createCourse(dto, user.sub);
  }
  @Get('courses') listCourses() { return this.courses.adminListCourses(); }
  @Get('courses/:id') getCourse(@Param('id') id: string) { return this.courses.adminGetCourse(Number(id)); }
  @Patch('courses/:id') updateCourse(@Param('id') id: string, @Body() dto: UpdateCourseDto) { return this.courses.updateCourse(Number(id), dto); }
  @Delete('courses/:id') softDeleteCourse(@Param('id') id: string) { return this.courses.softDeleteCourse(Number(id)); }

  // Allowed users for PRIVATE_USERS
  @Post('courses/:id/allowed-users')
  setAllowedUsers(@Param('id') id: string, @Body() dto: SetAllowedUsersDto) {
    return this.courses.setAllowedUsers(Number(id), dto.userUuidsCsv);
  }

 @Post('course-highlights')
  @ApiOkResponse({ description: 'Create a highlight bullet under a course' })
  createHighlight(@Body() dto: CreateCourseHighlightDto) {
    return this.courses.createCourseHighlight(dto);
  }

  @Get('courses/:courseId/course-highlights')
  @ApiParam({ name: 'courseId', type: Number })
  @ApiOkResponse({ description: 'List highlights ordered by type -> sortOrder -> id' })
  listHighlights(@Param('courseId') courseId: string) {
    return this.courses.listCourseHighlights(Number(courseId));
  }

  @Patch('course-highlights/:id')
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ description: 'Update highlight' })
  updateHighlight(@Param('id') id: string, @Body() dto: UpdateCourseHighlightDto) {
    return this.courses.updateCourseHighlight(Number(id), dto);
  }

  @Delete('course-highlights/:id')
  @ApiParam({ name: 'id', type: Number })
  @ApiOkResponse({ description: 'Delete highlight' })
  deleteHighlight(@Param('id') id: string) {
    return this.courses.deleteCourseHighlight(Number(id));
  }

  @Post('tags')
createTag(@Body() dto: CreateTagDto) {
  return this.courses.createTag(dto);
}

@Get('tags')
listTags() {
  return this.courses.ListTag();
}

// Course ↔ Tags

@Post('courses/:id/tags')
setCourseTags(
  @Param('id') id: string,
  @Body() dto: SetCourseTagsDto,
) {
  return this.courses.setCourseTags(Number(id), dto);
}
@Get('courses/:id/tags')
getCourseTags(@Param('id') id: string) {
  return this.courses.getCourseTags(Number(id));
}
}
