// src/course/admin/dto/lecture.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { LectureContentType } from '@prisma/client';

export class CreateLectureDto {
  @ApiProperty() @Type(() => Number) @IsInt() courseId!: number;
  @ApiProperty() @Type(() => Number) @IsInt() sectionId!: number;

  @ApiProperty() @IsString() title!: string;

  @ApiPropertyOptional({ enum: LectureContentType, default: LectureContentType.VIDEO })
  @IsOptional() @IsEnum(LectureContentType)
  contentType?: LectureContentType = LectureContentType.VIDEO;

  @ApiPropertyOptional() @IsOptional() @IsString() contentUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() articleHtml?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  durationSec?: number = 0;

  @ApiPropertyOptional({ default: false })
  @IsOptional() @IsBoolean()
  isPreview?: boolean = false;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  sortOrder?: number = 0;
}

export class UpdateLectureDto {
  @ApiPropertyOptional() @IsOptional() @IsString() title?: string;
  @ApiPropertyOptional({ enum: LectureContentType }) @IsOptional() @IsEnum(LectureContentType) contentType?: LectureContentType;
  @ApiPropertyOptional() @IsOptional() @IsString() contentUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() articleHtml?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) durationSec?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPreview?: boolean;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;

  // optional move
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() sectionId?: number;
}
