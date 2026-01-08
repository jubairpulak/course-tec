// src/course/admin/dto/tag.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Matches } from 'class-validator';

export class CreateTagDto {
  @ApiProperty({ example: 'Mobile Repairing' })
  @IsString()
  name!: string;

  @ApiProperty({
    example: 'mobile-repairing',
    pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
  })
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;
}

export class UpdateTagDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
