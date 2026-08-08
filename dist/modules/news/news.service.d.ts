import { CreateNewsDto } from './dto/create-news.dto';
import { UpdateNewsDto } from './dto/update-news.dto';
export declare class NewsService {
    findAll(): Promise<{
        message: string;
        data: any[];
    }>;
    findOne(id: string): Promise<{
        message: string;
        data: {};
    }>;
    create(dto: CreateNewsDto): Promise<{
        message: string;
        data: CreateNewsDto;
    }>;
    update(id: string, dto: UpdateNewsDto): Promise<{
        message: string;
        data: UpdateNewsDto;
    }>;
    remove(id: string): Promise<{
        message: string;
    }>;
}
