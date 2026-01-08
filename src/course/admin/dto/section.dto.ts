import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateSectionDto {
  @ApiProperty({
    example: 2,
    description: 'Parent course DB id',
    type: Number,
  })
  @Type(() => Number)
  @IsInt()
  courseId!: number;

  @ApiProperty({
    example: 'Introduction',
    description: 'Section title',
  })
  @IsString()
  title!: string;

  @ApiPropertyOptional({
    example: 0,
    default: 0,
    description: 'Ordering inside the course',
    type: Number,
    minimum: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number = 0;

  /**
   * NOTE:
   * Usually computed from lectures/quizzes (denormalized).
   * Keep optional; allow admin to override only if your product needs it.
   */
  @ApiPropertyOptional({
    example: 600,
    default: 0,
    description: 'Total duration of this section in seconds (optional override). Usually auto-computed.',
    type: Number,
    minimum: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  duration?: number = 0;

  @ApiPropertyOptional({
    example: 5,
    default: 0,
    description: 'Total lecture count in this section (optional override). Usually auto-computed.',
    type: Number,
    minimum: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lectureCount?: number = 0;
}

export class UpdateSectionDto {
  @ApiPropertyOptional({
    example: 'Getting Started',
    description: 'Section title',
  })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'Ordering inside the course',
    type: Number,
    minimum: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({
    example: 900,
    description: 'Total duration in seconds (optional override). Usually auto-computed.',
    type: Number,
    minimum: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  duration?: number;

  @ApiPropertyOptional({
    example: 8,
    description: 'Lecture count (optional override). Usually auto-computed.',
    type: Number,
    minimum: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lectureCount?: number;
}
