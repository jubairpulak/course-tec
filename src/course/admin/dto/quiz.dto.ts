import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export enum QuizGradingMode {
  BEST_SCORE = 'BEST_SCORE',
  LAST_SCORE = 'LAST_SCORE',
}

export class CreateQuizDto {
  @ApiProperty() @Type(() => Number) @IsInt()
  courseId!: number;

  @ApiProperty() @Type(() => Number) @IsInt()
  sectionId!: number;

  @ApiProperty() @IsString()
  title!: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  timeLimitSec?: number;

  @ApiPropertyOptional({ enum: QuizGradingMode, default: QuizGradingMode.LAST_SCORE })
  @IsOptional() @IsEnum(QuizGradingMode)
  gradingMode?: QuizGradingMode = QuizGradingMode.LAST_SCORE;

  @ApiPropertyOptional({ default: 60 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100)
  passMarkPercent?: number = 60;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  sortOrder?: number = 0;
}

export class UpdateQuizDto {
  @ApiPropertyOptional() @IsOptional() @IsString()
  title?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  timeLimitSec?: number;

  @ApiPropertyOptional({ enum: QuizGradingMode })
  @IsOptional() @IsEnum(QuizGradingMode)
  gradingMode?: QuizGradingMode;

  @ApiPropertyOptional()
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100)
  passMarkPercent?: number;

  @ApiPropertyOptional()
  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  sortOrder?: number;
}
