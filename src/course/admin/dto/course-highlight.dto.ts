import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export enum CourseHighlightTypeDto {
  LEARNING = 'LEARNING',
  AUDIENCE = 'AUDIENCE',
  INCLUDES = 'INCLUDES',
  REQUIREMENT = 'REQUIREMENT',
}

export class CreateCourseHighlightDto {
  @ApiProperty() @Type(() => Number) @IsInt() courseId!: number;

  @ApiProperty({ enum: CourseHighlightTypeDto })
  @IsEnum(CourseHighlightTypeDto)
  type!: CourseHighlightTypeDto;

  @ApiProperty({ example: 'আমি মোবাইল ফোন সার্ভিসিং শিখবো' })
  @IsString()
  text!: string;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number = 0;
}

export class UpdateCourseHighlightDto {
  @ApiPropertyOptional({ enum: CourseHighlightTypeDto })
  @IsOptional()
  @IsEnum(CourseHighlightTypeDto)
  type?: CourseHighlightTypeDto;

  @ApiPropertyOptional({ example: 'Updated bullet text' })
  @IsOptional()
  @IsString()
  text?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
