import { AuthService } from './auth.service';
import { SignupDto } from './dto/signup.dto';
import { SigninDto } from './dto/signin.dto';
export declare class AuthController {
    private readonly authService;
    constructor(authService: AuthService);
    signup(dto: SignupDto): Promise<{
        message: string;
        user: {
            id: number;
            username: string;
            email: string;
        };
    }>;
    signin(dto: SigninDto): Promise<{
        message: string;
        token: string;
        user: {
            id: number;
            username: string;
        };
    }>;
    signout(): Promise<{
        message: string;
    }>;
}
