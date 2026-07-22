import { Injectable } from '@nestjs/common';
import { CreateNewsDto } from './dto/create-news.dto';
import { UpdateNewsDto } from './dto/update-news.dto';

@Injectable()
export class NewsService {
  async findAll() {
    return { message: 'Get all news (mock)', data: [] };
  }

  async findOne(id: string) {
    return { message: `Get news ${id} (mock)`, data: {} };
  }

  async create(dto: CreateNewsDto) {
    return { message: 'News created (mock)', data: dto };
  }

  async update(id: string, dto: UpdateNewsDto) {
    return { message: `News ${id} updated (mock)`, data: dto };
  }

  async remove(id: string) {
    return { message: `News ${id} deleted (mock)` };
  }
}
