import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateNewsDto } from './create-news.dto';

export class BulkCreateNewsDto {
  @ApiProperty({
    type: [CreateNewsDto],
    description: 'Danh sách mảng các bài viết tin tức cần import vào database',
  })
  @IsArray({ message: 'Danh sách news phải là một mảng' })
  @ArrayNotEmpty({ message: 'Danh sách tin tức không được để rỗng' })
  @ArrayMaxSize(100, { message: 'Mỗi lần chỉ được import tối đa 100 bài viết' })
  @ValidateNested({ each: true })
  @Type(() => CreateNewsDto)
  items: CreateNewsDto[];
}
