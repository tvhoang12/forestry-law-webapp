export declare class Appointment {
    id: number;
    userId?: number;
    clientName: string;
    clientEmail: string;
    clientPhone?: string;
    lawyerId?: number;
    appointmentDate: Date;
    description?: string;
    status: string;
    createdAt?: Date;
    updatedAt?: Date;
}
