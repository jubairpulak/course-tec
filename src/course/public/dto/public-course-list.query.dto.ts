import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
  Max,
  IsArray,
} from 'class-validator';

export enum CourseSort {
  NEWEST = 'NEWEST',
  TOP_RATED = 'TOP_RATED',
  POPULAR = 'POPULAR',
  PRICE_LOW = 'PRICE_LOW',
  PRICE_HIGH = 'PRICE_HIGH',
}

export enum CourseLevel {
  BEGINNER = 'BEGINNER',
  INTERMEDIATE = 'INTERMEDIATE',
  ADVANCED = 'ADVANCED',
}

export class PublicCourseListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() q?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) limit?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() cursor?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() categoryId?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() subCategoryId?: number;

  @ApiPropertyOptional() @IsOptional() @IsString() organizationUuid?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) minPrice?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) maxPrice?: number;

  // ✅ সময়কাল (publishedAt range)
  @ApiPropertyOptional({ description: 'ISO date string' })
  @IsOptional()
  @IsString()
  publishedFrom?: string;

  @ApiPropertyOptional({ description: 'ISO date string' })
  @IsOptional()
  @IsString()
  publishedTo?: string;

  // ✅ কোর্সের ধরন
  @ApiPropertyOptional({ enum: CourseLevel })
  @IsOptional()
  @IsEnum(CourseLevel)
  level?: CourseLevel;

  @ApiPropertyOptional({ example: 'Bangla/English' })
  @IsOptional()
  @IsString()
  language?: string;

  // ✅ সময় (duration) filter (minutes)
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) durationMin?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) durationMax?: number;

  // ✅ tags filter (slug list)
  // frontend: tagSlugs=nestjs&tagSlugs=backend অথবা comma-separated এ যেকোনটা
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tagSlugs?: string[];

  @ApiPropertyOptional({ enum: CourseSort })
  @IsOptional()
  @IsEnum(CourseSort)
  sort?: CourseSort;
}
