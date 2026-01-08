import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export enum QuizQuestionType {
  TRUE_FALSE = 'TRUE_FALSE',
  SINGLE_SELECT = 'SINGLE_SELECT',
  MULTIPLE_SELECT = 'MULTIPLE_SELECT',
}

export enum QuizOptionKey {
  TRUE = 'TRUE',
  FALSE = 'FALSE',
}

// --------------------
// Questions
// --------------------
export class CreateQuestionDto {
  @ApiProperty() @Type(() => Number) @IsInt()
  quizId!: number;

  @ApiProperty() @IsString()
  prompt!: string;

  @ApiProperty({ enum: QuizQuestionType })
  @IsEnum(QuizQuestionType)
  type!: QuizQuestionType;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  marks?: number = 1;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  sortOrder?: number = 0;
}

export class UpdateQuestionDto {
  @ApiPropertyOptional() @IsOptional() @IsString()
  prompt?: string;

  @ApiPropertyOptional({ enum: QuizQuestionType })
  @IsOptional() @IsEnum(QuizQuestionType)
  type?: QuizQuestionType;

  @ApiPropertyOptional()
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  marks?: number;

  @ApiPropertyOptional()
  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  sortOrder?: number;
}

// --------------------
// Options
// --------------------
export class CreateOptionDto {
  @ApiProperty() @Type(() => Number) @IsInt()
  questionId!: number;

  @ApiProperty() @IsString()
  text!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional() @IsBoolean()
  isCorrect?: boolean = false;

  @ApiPropertyOptional({ enum: QuizOptionKey })
  @IsOptional() @IsEnum(QuizOptionKey)
  key?: QuizOptionKey;
}

export class UpdateOptionDto {
  @ApiPropertyOptional() @IsOptional() @IsString()
  text?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsBoolean()
  isCorrect?: boolean;

  @ApiPropertyOptional({ enum: QuizOptionKey })
  @IsOptional() @IsEnum(QuizOptionKey)
  key?: QuizOptionKey;
}
