import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { EMAIL_REGEX } from '../../shared';

export class LoginDto {
  @ApiProperty({ example: 'admin@bank.uz' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: 'validation.email.required' })
  @IsNotEmpty({ message: 'validation.email.required' })
  @MaxLength(254, { message: 'validation.email.pattern' })
  @Matches(EMAIL_REGEX, { message: 'validation.email.pattern' })
  email: string;

  @ApiProperty({ example: 'Demo@2026' })
  @IsString({ message: 'validation.password.required' })
  @IsNotEmpty({ message: 'validation.password.required' })
  @MaxLength(128, { message: 'validation.password.required' })
  password: string;
}
