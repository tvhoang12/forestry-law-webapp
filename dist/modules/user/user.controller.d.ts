import { UserService } from './user.service';
import { RegisterUserDto } from './dto/register-user.dto';
import { LoginUserDto } from './dto/login-user.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
export declare class UserController {
    private readonly userService;
    constructor(userService: UserService);
    register(dto: RegisterUserDto): Promise<{
        message: string;
        user: any;
    }>;
    login(dto: LoginUserDto): Promise<{
        message: string;
        token: string;
        user: {
            id: any;
            username: any;
            email: any;
            role: any;
            firstName: any;
            lastName: any;
            phoneNumber: any;
        };
    }>;
    logout(): Promise<{
        message: string;
    }>;
    findAll(): Promise<{
        message: string;
        data: any[];
    }>;
    findOne(id: number): Promise<{
        message: string;
        data: any;
    }>;
    create(dto: CreateUserDto): Promise<{
        message: string;
        user: any;
    }>;
    update(id: number, dto: UpdateUserDto): Promise<{
        message: string;
        user: any;
    }>;
    remove(id: number): Promise<{
        message: string;
    }>;
}
