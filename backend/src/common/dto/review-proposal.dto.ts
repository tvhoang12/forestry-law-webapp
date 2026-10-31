import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export enum ReviewActionEnum {
  APPROVE = 'approve',
  REJECT = 'reject',
}

export class ReviewProposalDto {
  @ApiProperty({
    enum: ReviewActionEnum,
    example: 'approve',
    description: 'Hành động xét duyệt: approve (Duyệt xuất bản) hoặc reject (Từ chối)',
  })
  @IsEnum(ReviewActionEnum, { message: 'Action phải là approve hoặc reject' })
  action: ReviewActionEnum;

  @ApiProperty({
    required: false,
    example: 'Nội dung đạt chuẩn, đồng ý phê duyệt lên cổng tin tức.',
    description: 'Ghi chú hoặc lý do duyệt / từ chối của Admin',
  })
  @IsOptional()
  @IsString()
  reviewNote?: string;
}

