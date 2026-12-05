import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Query, Req, UseGuards, UnauthorizedException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { AdminAuthGuard } from '../../common/guards/admin-auth.guard';
import { UserAuthGuard } from '../../common/guards/user-auth.guard';
import { OptionalUserAuthGuard } from '../../common/guards/optional-user-auth.guard';
import { ReviewProposalDto } from '../../common/dto/review-proposal.dto';
import { isAdminUser } from '../../common/utils/admin.util';

@ApiTags('Documents')
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách tài liệu / văn bản pháp luật đã duyệt' })
  @ApiResponse({ status: 200, description: 'Danh sách văn bản' })
  findAll() {
    return this.documentsService.findAll();
  }

  @Post('propose')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đề xuất tài liệu pháp luật mới (Dành cho gói Pro và Max trở lên)' })
  @ApiResponse({ status: 201, description: 'Đề xuất thành công, chờ Admin phê duyệt' })
  @ApiResponse({ status: 403, description: 'Gói cước không đủ điều kiện (yêu cầu gói Pro trở lên)' })
  proposeDocument(@Body() dto: CreateDocumentDto, @Req() req: any) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    const username = req.user?.username || 'Thành viên';
    return this.documentsService.propose(dto, userId, username, isAdminUser(req.user));
  }

  @Get('my-proposals')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xem các tài liệu pháp luật tôi đã đề xuất' })
  getMyProposals(@Req() req: any) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    return this.documentsService.getMyProposals(userId);
  }

  @Get('admin/proposals')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Danh sách tài liệu pháp luật chờ duyệt hoặc đã duyệt (Admin)' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'approved', 'rejected', 'all'] })
  findAdminProposals(
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.documentsService.findProposals(status || 'pending', page, limit);
  }

  @Patch('admin/proposals/:id/review')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xét duyệt tài liệu pháp luật đề xuất (Duyệt hoặc Từ chối)' })
  reviewProposal(
    @Param('id') id: string,
    @Body() dto: ReviewProposalDto,
    @Req() req: any,
  ) {
    // AdminAuthGuard đã gắn req.user là quản trị viên.
    return this.documentsService.reviewProposal(id, Number(req.user.id), dto.action, dto.reviewNote);
  }

  @Get(':id')
  @UseGuards(OptionalUserAuthGuard)
  @ApiOperation({ summary: 'Get document by ID', description: 'Văn bản chưa duyệt chỉ quản trị viên và người đề xuất xem được.' })
  @ApiResponse({ status: 200, description: 'Document details' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy văn bản (hoặc văn bản chưa duyệt)' })
  findOne(@Param('id') id: string, @Req() req: any) {
    return this.documentsService.findOne(id, req.user);
  }

  @Get(':id/download')
  @UseGuards(OptionalUserAuthGuard)
  @ApiOperation({ summary: 'Download document PDF' })
  @ApiResponse({ status: 200, description: 'Document downloaded' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy văn bản (hoặc văn bản chưa duyệt)' })
  download(@Param('id') id: string, @Req() req: any) {
    return this.documentsService.download(id, req.user);
  }

  @Post()
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Create new document' })
  @ApiResponse({ status: 201, description: 'Document created' })
  create(@Body() dto: CreateDocumentDto) {
    return this.documentsService.create(dto);
  }

  @Put(':id')
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Update document' })
  @ApiResponse({ status: 200, description: 'Document updated' })
  update(@Param('id') id: string, @Body() dto: UpdateDocumentDto) {
    return this.documentsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Delete document' })
  @ApiResponse({ status: 200, description: 'Document deleted' })
  remove(@Param('id') id: string) {
    return this.documentsService.remove(id);
  }
}
