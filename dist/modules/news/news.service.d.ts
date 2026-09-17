import { OnModuleInit } from '@nestjs/common';
import { CreateNewsDto } from './dto/create-news.dto';
import { UpdateNewsDto } from './dto/update-news.dto';
export declare class NewsService implements OnModuleInit {
    private readonly logger;
    private tablesInitialized;
    onModuleInit(): Promise<void>;
    ensureTablesAndSeed(): Promise<void>;
    seedInitialNews(): Promise<number>;
    findAll(search?: string, limit?: number, page?: number): Promise<{
        message: string;
        data: any[];
        page: number;
        limit: number;
    }>;
    findOne(id: number | string): Promise<{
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
    bulkCreate(items: CreateNewsDto[]): Promise<{
        message: string;
        count: number;
    }>;
    update(id: number | string, dto: UpdateNewsDto): Promise<{
        message: string;
        data: {
            id: number;
            title: any;
            content: any;
            mediaUrl: any;
            mediaType: any;
        };
    }>;
    remove(id: number | string): Promise<{
        message: string;
    }>;
}
