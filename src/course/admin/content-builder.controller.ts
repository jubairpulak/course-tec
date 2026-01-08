// src/course/admin/content-builder.controller.ts
import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CourseService } from '../course.service';

import { CreateSectionDto, UpdateSectionDto } from './dto/section.dto';
import { CreateLectureDto, UpdateLectureDto } from './dto/lecture.dto';
import { CreateQuizDto, UpdateQuizDto } from './dto/quiz.dto';
import { CreateQuestionDto, UpdateQuestionDto, CreateOptionDto, UpdateOptionDto } from './dto/quiz-question.dto';

@ApiTags('Admin Content Builder')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('admin/content')
export class ContentBuilderController {
  constructor(private readonly service: CourseService) {}

  // -----------------------
  // Sections
  // -----------------------
@Post('sections')
@ApiBody({ type: CreateSectionDto })
@ApiCreatedResponse({ description: 'Section created' })
createSection(@Body() dto: CreateSectionDto) {
  return this.service.createSection(dto);
}

@Get('sections/:id')
@ApiParam({
  name: 'id',
  type: Number,
  example: 12,
  description: 'Course section ID',
})
@ApiOkResponse({
  description: 'Single course section with lectures & quizzes',
})
getSectionById(@Param('id') id: string) {
  return this.service.getSectionById(+id);
}
@Patch('sections/:id')
@ApiParam({ name: 'id', type: Number, example: 12 })
@ApiBody({ type: UpdateSectionDto })
@ApiOkResponse({ description: 'Section updated' })
updateSection(@Param('id') id: string, @Body() dto: UpdateSectionDto) {
  return this.service.updateSection(+id, dto);
}

@Delete('sections/:id')
@ApiParam({ name: 'id', type: Number, example: 12 })
@ApiOkResponse({ description: 'Section deleted' })
deleteSection(@Param('id') id: string) {
  return this.service.deleteSection(+id);
}

  // -----------------------
  // Lectures
  // -----------------------
  @Post('lectures')
  @ApiOperation({ summary: 'Create a lecture under a section' })
  createLecture(@Body() dto: CreateLectureDto) {
    return this.service.createLecture(dto);
  }

  @Patch('lectures/:id')
  @ApiParam({ name: 'id' })
  @ApiOperation({ summary: 'Update a lecture' })
  updateLecture(@Param('id') id: string, @Body() dto: UpdateLectureDto) {
    return this.service.updateLecture(+id, dto);
  }

  @Delete('lectures/:id')
  @ApiParam({ name: 'id' })
  @ApiOperation({ summary: 'Delete a lecture' })
  deleteLecture(@Param('id') id: string) {
    return this.service.deleteLecture(+id);
  }

  // -----------------------
  // Quizzes
  // -----------------------
 // -----------------------
  // Quizzes
  // -----------------------
  @Post('quizzes')
  @ApiOperation({ summary: 'Create a quiz under a section' })
  @ApiBody({ type: CreateQuizDto })
  createQuiz(@Body() dto: CreateQuizDto) {
    return this.service.createQuiz(dto);
  }

  @Get('quizzes/:id')
  @ApiParam({ name: 'id', type: Number, example: 10 })
  @ApiOkResponse({ description: 'Quiz details with questions & options' })
  getQuizById(@Param('id') id: string) {
    return this.service.adminGetQuizById(+id);
  }

  @Patch('quizzes/:id')
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: UpdateQuizDto })
  updateQuiz(@Param('id') id: string, @Body() dto: UpdateQuizDto) {
    return this.service.updateQuiz(+id, dto);
  }

  @Delete('quizzes/:id')
  @ApiParam({ name: 'id', type: Number })
  deleteQuiz(@Param('id') id: string) {
    return this.service.deleteQuiz(+id);
  }

  // -----------------------
  // Questions
  // -----------------------
  @Post('questions')
  @ApiOperation({ summary: 'Create a question under a quiz' })
  @ApiBody({ type: CreateQuestionDto })
  createQuestion(@Body() dto: CreateQuestionDto) {
    return this.service.createQuestion(dto);
  }

  @Get('questions/:id')
  @ApiParam({ name: 'id', type: Number })
  getQuestionById(@Param('id') id: string) {
    return this.service.adminGetQuestionById(+id);
  }

  @Patch('questions/:id')
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: UpdateQuestionDto })
  updateQuestion(@Param('id') id: string, @Body() dto: UpdateQuestionDto) {
    return this.service.updateQuestion(+id, dto);
  }

  @Delete('questions/:id')
  @ApiParam({ name: 'id', type: Number })
  deleteQuestion(@Param('id') id: string) {
    return this.service.deleteQuestion(+id);
  }

  // -----------------------
  // Options
  // -----------------------
  @Post('options')
  @ApiOperation({ summary: 'Create an option under a question' })
  @ApiBody({ type: CreateOptionDto })
  createOption(@Body() dto: CreateOptionDto) {
    return this.service.createOption(dto);
  }

  @Patch('options/:id')
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: UpdateOptionDto })
  updateOption(@Param('id') id: string, @Body() dto: UpdateOptionDto) {
    return this.service.updateOption(+id, dto);
  }

  @Delete('options/:id')
  @ApiParam({ name: 'id', type: Number })
  deleteOption(@Param('id') id: string) {
    return this.service.deleteOption(+id);
  }

  // -----------------------
  // Utility (optional)
  // -----------------------
  @Post('quizzes/:id/recompute-marks')
  @ApiParam({ name: 'id', type: Number })
  recomputeMarks(@Param('id') id: string) {
    return this.service.recomputeQuizTotalMarks(+id);
  }
}
