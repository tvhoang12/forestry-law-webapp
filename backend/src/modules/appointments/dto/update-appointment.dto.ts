import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateAppointmentDto {
  @ApiPropertyOptional({ example: 'Nguyễn Văn A' })
  clientName?: string;

  @ApiPropertyOptional({ example: 'client@example.com' })
  clientEmail?: string;

  @ApiPropertyOptional({ example: '0987654321' })
  clientPhone?: string;

  @ApiPropertyOptional({ example: 2 })
  lawyerId?: number;

  @ApiPropertyOptional({ example: '2026-08-01T10:00:00.000Z' })
  appointmentDate?: Date;

  @ApiPropertyOptional({ example: 'Nhu cầu tư vấn luật' })
  description?: string;

  @ApiPropertyOptional({ example: 'Confirmed' })
  status?: string;
}
