import { IsOptional, IsString, MaxLength, IsIn, ValidateIf } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateProfileDto {
  @ApiPropertyOptional({ description: 'Họ của người dùng', example: 'Nguyễn' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString({ message: 'Họ phải là chuỗi ký tự.' })
  @MaxLength(100, { message: 'Họ tối đa 100 ký tự.' })
  firstName?: string;

  @ApiPropertyOptional({ description: 'Tên của người dùng', example: 'Văn A' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString({ message: 'Tên phải là chuỗi ký tự.' })
  @MaxLength(100, { message: 'Tên tối đa 100 ký tự.' })
  lastName?: string;

  @ApiPropertyOptional({ description: 'Số điện thoại', example: '0912345678' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString({ message: 'Số điện thoại phải là chuỗi ký tự.' })
  @MaxLength(50, { message: 'Số điện thoại tối đa 50 ký tự.' })
  phoneNumber?: string;

  @ApiPropertyOptional({ description: 'Đường dẫn ảnh đại diện (URL ảnh trên server hoặc null nếu gỡ ảnh)' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString({ message: 'Ảnh đại diện phải là chuỗi ký tự.' })
  avatarUrl?: string | null;

  @ApiPropertyOptional({ description: 'Giới tính (Nam, Nữ, Khác)', example: 'Nam' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString({ message: 'Giới tính phải là chuỗi ký tự.' })
  @IsIn(['Nam', 'Nữ', 'Khác'], { message: 'Giới tính phải là Nam, Nữ hoặc Khác.' })
  gender?: string | null;

  @ApiPropertyOptional({ description: 'Ngày sinh (YYYY-MM-DD)', example: '1990-05-15' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString({ message: 'Ngày sinh phải là chuỗi ký tự.' })
  dateOfBirth?: string | null;

  @ApiPropertyOptional({ description: 'Địa chỉ cư trú', example: 'Hà Nội, Việt Nam' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString({ message: 'Địa chỉ phải là chuỗi ký tự.' })
  @MaxLength(255, { message: 'Địa chỉ tối đa 255 ký tự.' })
  address?: string | null;

  @ApiPropertyOptional({ description: 'Đơn vị công tác hoặc nghề nghiệp (tùy chọn)', example: 'Chi cục Kiểm lâm' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString({ message: 'Đơn vị công tác phải là chuỗi ký tự.' })
  @MaxLength(255, { message: 'Đơn vị công tác tối đa 255 ký tự.' })
  organization?: string | null;

  @ApiPropertyOptional({ description: 'Số Căn cước công dân / Mã định danh (tùy chọn)', example: '001200000000' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString({ message: 'Số CCCD phải là chuỗi ký tự.' })
  @MaxLength(50, { message: 'Số CCCD tối đa 50 ký tự.' })
  citizenId?: string | null;

  @ApiPropertyOptional({ description: 'Giới thiệu bản thân / Tiểu sử ngắn (tùy chọn)', example: 'Chuyên viên tư vấn lâm nghiệp...' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString({ message: 'Giới thiệu bản thân phải là chuỗi ký tự.' })
  @MaxLength(1000, { message: 'Giới thiệu bản thân tối đa 1000 ký tự.' })
  bio?: string | null;
}
