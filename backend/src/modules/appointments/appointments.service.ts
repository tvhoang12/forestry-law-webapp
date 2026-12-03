import { Injectable, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { sql, poolPromise } from '../../core/database/database.provider';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';

@Injectable()
export class AppointmentsService {
  async findAll() {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Database connection failed');
    }
    const result = await pool.request().query('SELECT * FROM Appointments ORDER BY createdAt DESC');
    return {
      message: 'Get all appointments from DB (toy)',
      data: result.recordset,
    };
  }

  async findOne(id: number) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Database connection failed');
    }
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('SELECT * FROM Appointments WHERE id = @id');

    if (result.recordset.length === 0) {
      throw new NotFoundException('Appointment not found');
    }
    return {
      message: `Get appointment ${id} from DB (toy)`,
      data: result.recordset[0],
    };
  }

  async create(dto: CreateAppointmentDto) {
    const { userId, clientName, clientEmail, clientPhone, lawyerId, appointmentDate, description } = dto;

    const finalClientName = clientName || dto.fullName || 'Anonymous Client';
    const finalClientEmail = clientEmail || dto.email || 'client@example.com';
    const finalClientPhone = clientPhone || dto.phone || null;
    const finalDescription = description || dto.content || '';

    let finalAppointmentDate = appointmentDate ? new Date(appointmentDate) : new Date();
    if (dto.date) {
      const timeStr = dto.time ? `T${dto.time}:00` : 'T00:00:00';
      const parsed = new Date(`${dto.date}${timeStr}`);
      if (!isNaN(parsed.getTime())) {
        finalAppointmentDate = parsed;
      }
    }

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Database connection failed');
    }

    const result = await pool
      .request()
      .input('userId', sql.Int, userId || null)
      .input('clientName', sql.NVarChar, finalClientName)
      .input('clientEmail', sql.NVarChar, finalClientEmail)
      .input('clientPhone', sql.NVarChar, finalClientPhone)
      .input('lawyerId', sql.Int, lawyerId || null)
      .input('appointmentDate', sql.DateTime, finalAppointmentDate)
      .input('description', sql.NVarChar, finalDescription)
      .query(`
        INSERT INTO Appointments (userId, clientName, clientEmail, clientPhone, lawyerId, appointmentDate, description, status, createdAt, updatedAt)
        VALUES (@userId, @clientName, @clientEmail, @clientPhone, @lawyerId, @appointmentDate, @description, 'Pending', NOW(), NOW())
      `);

    const created = await pool
      .request()
      .input('id', sql.Int, result.insertId)
      .query('SELECT * FROM Appointments WHERE id = @id');

    return {
      message: 'Appointment created in DB successfully (toy)',
      data: created.recordset[0],
    };
  }

  async update(id: number, dto: UpdateAppointmentDto) {
    const { clientName, clientEmail, clientPhone, lawyerId, appointmentDate, description, status } = dto;

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Database connection failed');
    }

    const checkResult = await pool
      .request()
      .input('id', sql.Int, id)
      .query('SELECT * FROM Appointments WHERE id = @id');

    if (checkResult.recordset.length === 0) {
      throw new NotFoundException('Appointment not found');
    }

    const current = checkResult.recordset[0];

    const finalClientName = clientName !== undefined ? clientName : current.clientName;
    const finalClientEmail = clientEmail !== undefined ? clientEmail : current.clientEmail;
    const finalClientPhone = clientPhone !== undefined ? clientPhone : current.clientPhone;
    const finalLawyerId = lawyerId !== undefined ? lawyerId : current.lawyerId;
    const finalAppointmentDate = appointmentDate !== undefined ? new Date(appointmentDate) : current.appointmentDate;
    const finalDescription = description !== undefined ? description : current.description;
    const finalStatus = status !== undefined ? status : current.status;

    await pool
      .request()
      .input('id', sql.Int, id)
      .input('clientName', sql.NVarChar, finalClientName)
      .input('clientEmail', sql.NVarChar, finalClientEmail)
      .input('clientPhone', sql.NVarChar, finalClientPhone)
      .input('lawyerId', sql.Int, finalLawyerId)
      .input('appointmentDate', sql.DateTime, finalAppointmentDate)
      .input('description', sql.NVarChar, finalDescription)
      .input('status', sql.NVarChar, finalStatus)
      .query(`
        UPDATE Appointments 
        SET clientName = @clientName, 
            clientEmail = @clientEmail, 
            clientPhone = @clientPhone, 
            lawyerId = @lawyerId, 
            appointmentDate = @appointmentDate, 
            description = @description, 
            status = @status, 
            updatedAt = NOW()
        WHERE id = @id
      `);

    const updated = await pool
      .request()
      .input('id', sql.Int, id)
      .query('SELECT * FROM Appointments WHERE id = @id');

    return {
      message: `Appointment ${id} updated in DB (toy)`,
      data: updated.recordset[0],
    };
  }

  async remove(id: number) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Database connection failed');
    }

    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM Appointments WHERE id = @id LIMIT 1');

    if (result.rowsAffected[0] === 0) {
      throw new NotFoundException('Appointment not found');
    }

    return {
      message: `Appointment ${id} deleted from DB (toy)`,
    };
  }
}
