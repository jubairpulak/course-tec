// src/course/public/public.controller.ts
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CourseService } from '../course.service';
import { PublicCourseListQueryDto } from './dto/public-course-list.query.dto';

@ApiTags('Public Courses')
@Controller('public/courses')
export class PublicController {
  constructor(private readonly courses: CourseService) {}
  @Get('categories')
  @ApiQuery({ name: 'includeSub', required: false, type: Boolean })
  @ApiOkResponse({ description: 'Public categories for filter dropdown' })
  categories(@Query('includeSub') includeSub?: string) {
    const flag = includeSub === 'true' || includeSub === '1';
    console.log(flag,includeSub);
    return this.courses.publicCategories(flag);
  }


  @Get('subcategories')
  @ApiQuery({ name: 'categoryId', required: false, type: Number })
  @ApiOkResponse({ description: 'Public subcategories for filter dropdown' })
  subCategories(@Query('categoryId') categoryId?: string) {
    return this.courses.publicSubCategories(categoryId ? Number(categoryId) : undefined);
  }
  @Get()
  list(@Query() q: PublicCourseListQueryDto) {
    return this.courses.publicList(q);
  }

  @Get(':id')
  detail(@Param('id') id: number) {
    return this.courses.publicDetailBySlug(id);
  }

}
