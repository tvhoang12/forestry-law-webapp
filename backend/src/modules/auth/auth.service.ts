import { Injectable } from '@nestjs/common';
import { SignupDto } from './dto/signup.dto';
import { SigninDto } from './dto/signin.dto';
import { UserService } from '../user/user.service';

@Injectable()
export class AuthService {
  constructor(private readonly userService: UserService) {}

  async signup(dto: SignupDto) {
    return this.userService.register({
      username: dto.username,
      email: dto.email,
      password: dto.password,
      reCheckPassword: dto.password,
      firstName: dto.username,
      lastName: 'User',
      phoneNumber: '0900000000',
    });
  }

  async signin(dto: SigninDto) {
    return this.userService.login({
      username: dto.username,
      password: dto.password,
    });
  }

  async signout() {
    return this.userService.logout();
  }
}
