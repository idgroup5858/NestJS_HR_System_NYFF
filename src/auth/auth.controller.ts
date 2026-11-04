import { Body, Controller, Get, HttpCode, Patch, Post, Req } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { AuthedRequest } from './auth.guard';
import { AuthService } from './auth.service';
import { Public } from './public.decorator';

class CredentialsDto {
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  login: string;

  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password: string;
}

class LoginDto {
  @IsString()
  @MaxLength(64)
  login: string;

  @IsString()
  @MaxLength(128)
  password: string;
}

class ChangePasswordDto {
  @IsString()
  currentPassword: string;

  @IsString()
  @MinLength(6)
  @MaxLength(128)
  newPassword: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Get('status')
  status() {
    return this.auth.status();
  }

  @Public()
  @Post('setup')
  setup(@Body() dto: CredentialsDto) {
    return this.auth.setup(dto.login, dto.password);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.login, dto.password);
  }

  @Get('me')
  me(@Req() request: AuthedRequest) {
    return { id: request.admin.sub, login: request.admin.login };
  }

  @Patch('password')
  @HttpCode(204)
  async changePassword(@Req() request: AuthedRequest, @Body() dto: ChangePasswordDto) {
    await this.auth.changePassword(request.admin.sub, dto.currentPassword, dto.newPassword);
  }
}
