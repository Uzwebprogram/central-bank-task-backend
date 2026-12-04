import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import {
  EMAIL_REGEX,
  NAME_MAX,
  NAME_MIN,
  NAME_REGEX,
  PASSWORD_REGEX,
  ROLE_CODES,
  type RoleCode,
} from '../../../shared';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CreateUserDto {
  @ApiProperty({ example: "O'tkir" })
  @Transform(trim)
  @IsString({ message: 'validation.firstName.required' })
  @IsNotEmpty({ message: 'validation.firstName.required' })
  @Length(NAME_MIN, NAME_MAX, { message: 'validation.firstName.length' })
  @Matches(NAME_REGEX, { message: 'validation.firstName.pattern' })
  firstName: string;

  @ApiProperty({ example: 'Karimov' })
  @Transform(trim)
  @IsString({ message: 'validation.lastName.required' })
  @IsNotEmpty({ message: 'validation.lastName.required' })
  @Length(NAME_MIN, NAME_MAX, { message: 'validation.lastName.length' })
  @Matches(NAME_REGEX, { message: 'validation.lastName.pattern' })
  lastName: string;

  @ApiProperty({ example: 'otkir.k@bank.uz' })
  @Transform(trimLower)
  @IsString({ message: 'validation.email.required' })
  @IsNotEmpty({ message: 'validation.email.required' })
  @MaxLength(254, { message: 'validation.email.pattern' })
  @Matches(EMAIL_REGEX, { message: 'validation.email.pattern' })
  email: string;

  @ApiProperty({ example: 'Kz7!mPq2xR4t', minLength: 8, maxLength: 64 })
  @IsString({ message: 'validation.password.required' })
  @IsNotEmpty({ message: 'validation.password.required' })
  @Matches(PASSWORD_REGEX, { message: 'validation.password.pattern' })
  password: string;

  @ApiProperty({ type: [Number], example: [2] })
  @IsArray({ message: 'validation.roles.required' })
  @ArrayMinSize(1, { message: 'validation.roles.required' })
  @ArrayUnique({ message: 'validation.roles.required' })
  @IsInt({ each: true, message: 'validation.roles.required' })
  roleIds: number[];
}

export class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'validation.firstName.required' })
  @IsNotEmpty({ message: 'validation.firstName.required' })
  @Length(NAME_MIN, NAME_MAX, { message: 'validation.firstName.length' })
  @Matches(NAME_REGEX, { message: 'validation.firstName.pattern' })
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'validation.lastName.required' })
  @IsNotEmpty({ message: 'validation.lastName.required' })
  @Length(NAME_MIN, NAME_MAX, { message: 'validation.lastName.length' })
  @Matches(NAME_REGEX, { message: 'validation.lastName.pattern' })
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimLower)
  @IsString({ message: 'validation.email.required' })
  @MaxLength(254, { message: 'validation.email.pattern' })
  @Matches(EMAIL_REGEX, { message: 'validation.email.pattern' })
  email?: string;

  @ApiPropertyOptional({ description: 'Leave out to keep the current password' })
  @IsOptional()
  @IsString({ message: 'validation.password.pattern' })
  @Matches(PASSWORD_REGEX, { message: 'validation.password.pattern' })
  password?: string;

  @ApiPropertyOptional({ type: [Number] })
  @IsOptional()
  @IsArray({ message: 'validation.roles.required' })
  @ArrayMinSize(1, { message: 'validation.roles.required' })
  @ArrayUnique({ message: 'validation.roles.required' })
  @IsInt({ each: true, message: 'validation.roles.required' })
  roleIds?: number[];
}

export class SetStatusDto {
  @ApiProperty()
  @IsBoolean({ message: 'validation.boolean' })
  isActive: boolean;
}

export const USER_SORT_FIELDS = ['name', 'email', 'createdAt', 'lastLoginAt'] as const;
export type UserSortField = (typeof USER_SORT_FIELDS)[number];

export class ListUsersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100, { message: 'validation.invalid' })
  search?: string;

  @IsOptional()
  @IsIn(ROLE_CODES, { message: 'validation.enum' })
  role?: RoleCode;

  @IsOptional()
  @IsIn(['active', 'blocked'], { message: 'validation.enum' })
  status?: 'active' | 'blocked';

  @IsOptional()
  @IsIn(USER_SORT_FIELDS, { message: 'validation.enum' })
  sortBy: UserSortField = 'createdAt';
}
