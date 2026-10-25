import { NewsMediaDto } from '../dto/create-news.dto';

export class News {
  id: number;
  title: string;
  content: string;
  media?: NewsMediaDto[];
  mediaUrl?: string;
  mediaType?: string;
  categoryName?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
