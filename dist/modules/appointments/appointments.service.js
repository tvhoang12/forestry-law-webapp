"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppointmentsService = void 0;
const common_1 = require("@nestjs/common");
const database_provider_1 = require("../../core/database/database.provider");
let AppointmentsService = class AppointmentsService {
    async findAll() {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Database connection failed');
        }
        const result = await pool.request().query('SELECT * FROM Appointments ORDER BY createdAt DESC');
        return {
            message: 'Get all appointments from DB (toy)',
            data: result.recordset,
        };
    }
    async findOne(id) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Database connection failed');
        }
        const result = await pool
            .request()
            .input('id', database_provider_1.sql.Int, id)
            .query('SELECT * FROM Appointments WHERE id = @id');
        if (result.recordset.length === 0) {
            throw new common_1.NotFoundException('Appointment not found');
        }
        return {
            message: `Get appointment ${id} from DB (toy)`,
            data: result.recordset[0],
        };
    }
    async create(dto) {
        const { userId, clientName, clientEmail, clientPhone, lawyerId, appointmentDate, description } = dto;
        const finalClientName = clientName || 'Anonymous Client';
        const finalClientEmail = clientEmail || 'client@example.com';
        const finalAppointmentDate = appointmentDate ? new Date(appointmentDate) : new Date();
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Database connection failed');
        }
        const result = await pool
            .request()
            .input('userId', database_provider_1.sql.Int, userId || null)
            .input('clientName', database_provider_1.sql.NVarChar, finalClientName)
            .input('clientEmail', database_provider_1.sql.NVarChar, finalClientEmail)
            .input('clientPhone', database_provider_1.sql.NVarChar, clientPhone || null)
            .input('lawyerId', database_provider_1.sql.Int, lawyerId || null)
            .input('appointmentDate', database_provider_1.sql.DateTime, finalAppointmentDate)
            .input('description', database_provider_1.sql.NVarChar, description || '')
            .query(`
        INSERT INTO Appointments (userId, clientName, clientEmail, clientPhone, lawyerId, appointmentDate, description, status, createdAt, updatedAt)
        OUTPUT INSERTED.*
        VALUES (@userId, @clientName, @clientEmail, @clientPhone, @lawyerId, @appointmentDate, @description, 'Pending', GETDATE(), GETDATE())
      `);
        return {
            message: 'Appointment created in DB successfully (toy)',
            data: result.recordset[0],
        };
    }
    async update(id, dto) {
        const { clientName, clientEmail, clientPhone, lawyerId, appointmentDate, description, status } = dto;
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Database connection failed');
        }
        const checkResult = await pool
            .request()
            .input('id', database_provider_1.sql.Int, id)
            .query('SELECT * FROM Appointments WHERE id = @id');
        if (checkResult.recordset.length === 0) {
            throw new common_1.NotFoundException('Appointment not found');
        }
        const current = checkResult.recordset[0];
        const finalClientName = clientName !== undefined ? clientName : current.clientName;
        const finalClientEmail = clientEmail !== undefined ? clientEmail : current.clientEmail;
        const finalClientPhone = clientPhone !== undefined ? clientPhone : current.clientPhone;
        const finalLawyerId = lawyerId !== undefined ? lawyerId : current.lawyerId;
        const finalAppointmentDate = appointmentDate !== undefined ? new Date(appointmentDate) : current.appointmentDate;
        const finalDescription = description !== undefined ? description : current.description;
        const finalStatus = status !== undefined ? status : current.status;
        const result = await pool
            .request()
            .input('id', database_provider_1.sql.Int, id)
            .input('clientName', database_provider_1.sql.NVarChar, finalClientName)
            .input('clientEmail', database_provider_1.sql.NVarChar, finalClientEmail)
            .input('clientPhone', database_provider_1.sql.NVarChar, finalClientPhone)
            .input('lawyerId', database_provider_1.sql.Int, finalLawyerId)
            .input('appointmentDate', database_provider_1.sql.DateTime, finalAppointmentDate)
            .input('description', database_provider_1.sql.NVarChar, finalDescription)
            .input('status', database_provider_1.sql.NVarChar, finalStatus)
            .query(`
        UPDATE Appointments 
        SET clientName = @clientName, 
            clientEmail = @clientEmail, 
            clientPhone = @clientPhone, 
            lawyerId = @lawyerId, 
            appointmentDate = @appointmentDate, 
            description = @description, 
            status = @status, 
            updatedAt = GETDATE()
        OUTPUT INSERTED.*
        WHERE id = @id
      `);
        return {
            message: `Appointment ${id} updated in DB (toy)`,
            data: result.recordset[0],
        };
    }
    async remove(id) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Database connection failed');
        }
        const result = await pool
            .request()
            .input('id', database_provider_1.sql.Int, id)
            .query('DELETE FROM Appointments OUTPUT DELETED.id WHERE id = @id');
        if (result.recordset.length === 0) {
            throw new common_1.NotFoundException('Appointment not found');
        }
        return {
            message: `Appointment ${id} deleted from DB (toy)`,
        };
    }
};
exports.AppointmentsService = AppointmentsService;
exports.AppointmentsService = AppointmentsService = __decorate([
    (0, common_1.Injectable)()
], AppointmentsService);
//# sourceMappingURL=appointments.service.js.map