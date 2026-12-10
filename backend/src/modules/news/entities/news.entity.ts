import { NewsMediaDto } from '../dto/create-news.dto';

export class News {
  id: number;
  title: string;
  content: string;
  media?: NewsMediaDto[];
  mediaUrl?: string;
  mediaType?: string;
  thumbnailUrl?: string | null;
  categoryName?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
