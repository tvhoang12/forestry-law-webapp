import { NewsService } from './news.service';
import { CreateNewsDto } from './dto/create-news.dto';
import { UpdateNewsDto } from './dto/update-news.dto';
import { BulkCreateNewsDto } from './dto/bulk-create-news.dto';
export declare class NewsController {
    private readonly newsService;
    constructor(newsService: NewsService);
    findAll(search?: string, limit?: number, page?: number): Promise<{
        message: string;
        data: any[];
        page: number;
        limit: number;
    }>;
    findOne(id: string): Promise<{
        message: string;
        data: any;
    }>;
    create(dto: CreateNewsDto): Promise<{
        message: string;
        data: {
            id: any;
            title: string;
            content: string;
            mediaUrl: string;
            mediaType: string;
        };
    }>;
    bulkCreate(bulkDto: BulkCreateNewsDto): Promise<{
        message: string;
        count: number;
    }>;
    update(id: string, dto: UpdateNewsDto): Promise<{
        message: string;
        data: {
            id: number;
            title: any;
            content: any;
            mediaUrl: any;
            mediaType: any;
        };
    }>;
    remove(id: string): Promise<{
        message: string;
    }>;
}
