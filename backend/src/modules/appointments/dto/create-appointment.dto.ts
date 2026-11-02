import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEmail, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateAppointmentDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber({}, { message: 'userId phải là số' })
  userId?: number;

  @ApiPropertyOptional({ example: 'Nguyễn Văn A' })
  @IsOptional()
  @IsString({ message: 'clientName phải là chuỗi' })
  clientName?: string;

  @ApiPropertyOptional({ example: 'client@example.com' })
  @IsOptional()
  @IsEmail({}, { message: 'clientEmail không đúng định dạng' })
  clientEmail?: string;

  @ApiPropertyOptional({ example: '0987654321' })
  @IsOptional()
  @IsString({ message: 'clientPhone phải là chuỗi' })
  clientPhone?: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsNumber({}, { message: 'lawyerId phải là số' })
  lawyerId?: number;

  @ApiPropertyOptional({ example: '2026-08-01T10:00:00.000Z' })
  @IsOptional()
  @IsDateString({}, { message: 'appointmentDate phải là định dạng ISO date string' })
  appointmentDate?: Date;

  @ApiPropertyOptional({ example: 'Nhu cầu tư vấn luật rừng đặc dụng' })
  @IsOptional()
  @IsString({ message: 'description phải là chuỗi' })
  description?: string;

  // Frontend alias fields
  @ApiPropertyOptional({ example: 'Nguyễn Văn A' })
  @IsOptional()
  @IsString()
  fullName?: string;

  @ApiPropertyOptional({ example: 'client@example.com' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ example: '0987654321' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: '2026-08-01' })
  @IsOptional()
  @IsString()
  date?: string;

  @ApiPropertyOptional({ example: '10:00' })
  @IsOptional()
  @IsString()
  time?: string;

  @ApiPropertyOptional({ example: 'Nhu cầu tư vấn pháp lý' })
  @IsOptional()
  @IsString()
  content?: string;
}

