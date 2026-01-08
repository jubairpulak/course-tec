import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';



export class SubmitQuizDto {
  @ApiPropertyOptional({ example: 120 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  timeSpentSec?: number;
}
export class AnswerQuizQuestionDto {
  @ApiProperty({ type: [Number], example: [11] })
  @IsArray()
  @ArrayNotEmpty()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  selectedOptionIds!: number[];
}
