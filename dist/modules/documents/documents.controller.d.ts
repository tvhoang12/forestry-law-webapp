import { DocumentsService } from './documents.service';
import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
export declare class DocumentsController {
    private readonly documentsService;
    constructor(documentsService: DocumentsService);
    findAll(): Promise<{
        message: string;
        data: any[];
    }>;
    findOne(id: string): Promise<{
        message: string;
        data: {};
    }>;
    download(id: string): Promise<{
        message: string;
    }>;
    create(dto: CreateDocumentDto): Promise<{
        message: string;
        data: CreateDocumentDto;
    }>;
    update(id: string, dto: UpdateDocumentDto): Promise<{
        message: string;
        data: UpdateDocumentDto;
    }>;
    remove(id: string): Promise<{
        message: string;
    }>;
}
