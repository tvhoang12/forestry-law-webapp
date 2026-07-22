import { Injectable } from '@nestjs/common';
import { SignupDto } from './dto/signup.dto';
import { SigninDto } from './dto/signin.dto';

@Injectable()
export class AuthService {
  async signup(dto: SignupDto) {
    const { username, email } = dto;
    return {
      message: 'Signup successful (mock)',
      user: { id: 1, username, email },
    };
  }

  async signin(dto: SigninDto) {
    const { username } = dto;
    return {
      message: 'Signin successful (mock)',
      token: 'mock_jwt_token_123',
      user: { id: 1, username },
    };
  }

  async signout() {
    return {
      message: 'Signout successful (mock)',
    };
  }
}
