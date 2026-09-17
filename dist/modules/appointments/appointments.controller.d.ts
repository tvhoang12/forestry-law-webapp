import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
export declare class AppointmentsController {
    private readonly appointmentsService;
    constructor(appointmentsService: AppointmentsService);
    findAll(): Promise<{
        message: string;
        data: any[];
    }>;
    findOne(id: number): Promise<{
        message: string;
        data: any;
    }>;
    create(dto: CreateAppointmentDto): Promise<{
        message: string;
        data: any;
    }>;
    update(id: number, dto: UpdateAppointmentDto): Promise<{
        message: string;
        data: any;
    }>;
    remove(id: number): Promise<{
        message: string;
    }>;
}
