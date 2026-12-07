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
  @ApiProperty({ example: "O'tkir", minLength: NAME_MIN, maxLength: NAME_MAX })
  @Transform(trim)
  @IsString({ message: 'validation.firstName.required' })
  @IsNotEmpty({ message: 'validation.firstName.required' })
  @Length(NAME_MIN, NAME_MAX, { message: 'validation.firstName.length' })
  @Matches(NAME_REGEX, { message: 'validation.firstName.pattern' })
  firstName: string;

  @ApiProperty({ example: 'Karimov', minLength: NAME_MIN, maxLength: NAME_MAX })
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

  @ApiProperty({
    example: 'Kz7!mPq2xR4t',
    minLength: 8,
    maxLength: 64,
    description:
      '8-64 characters, at least one capital letter and one special character, no spaces',
  })
  @IsString({ message: 'validation.password.required' })
  @IsNotEmpty({ message: 'validation.password.required' })
  @Matches(PASSWORD_REGEX, { message: 'validation.password.pattern' })
  password: string;

  @ApiProperty({
    type: [Number],
    example: [2],
    description: 'Role ids from GET /roles; ADMIN is not allowed',
  })
  @IsArray({ message: 'validation.roles.required' })
  @ArrayMinSize(1, { message: 'validation.roles.required' })
  @ArrayUnique({ message: 'validation.roles.required' })
  @IsInt({ each: true, message: 'validation.roles.required' })
  roleIds: number[];
}

export class UpdateUserDto {
  @ApiPropertyOptional({ example: "O'tkir", minLength: NAME_MIN, maxLength: NAME_MAX })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'validation.firstName.required' })
  @IsNotEmpty({ message: 'validation.firstName.required' })
  @Length(NAME_MIN, NAME_MAX, { message: 'validation.firstName.length' })
  @Matches(NAME_REGEX, { message: 'validation.firstName.pattern' })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Karimov', minLength: NAME_MIN, maxLength: NAME_MAX })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'validation.lastName.required' })
  @IsNotEmpty({ message: 'validation.lastName.required' })
  @Length(NAME_MIN, NAME_MAX, { message: 'validation.lastName.length' })
  @Matches(NAME_REGEX, { message: 'validation.lastName.pattern' })
  lastName?: string;

  @ApiPropertyOptional({ example: 'otkir.karimov@bank.uz' })
  @IsOptional()
  @Transform(trimLower)
  @IsString({ message: 'validation.email.required' })
  @MaxLength(254, { message: 'validation.email.pattern' })
  @Matches(EMAIL_REGEX, { message: 'validation.email.pattern' })
  email?: string;

  @ApiPropertyOptional({
    example: 'Yangi!Parol7',
    minLength: 8,
    maxLength: 64,
    description: 'Leave out to keep the current password',
  })
  @IsOptional()
  @IsString({ message: 'validation.password.pattern' })
  @Matches(PASSWORD_REGEX, { message: 'validation.password.pattern' })
  password?: string;

  @ApiPropertyOptional({
    type: [Number],
    example: [2, 3],
    description: 'Role ids from GET /roles; ADMIN is not allowed',
  })
  @IsOptional()
  @IsArray({ message: 'validation.roles.required' })
  @ArrayMinSize(1, { message: 'validation.roles.required' })
  @ArrayUnique({ message: 'validation.roles.required' })
  @IsInt({ each: true, message: 'validation.roles.required' })
  roleIds?: number[];
}

export class SetStatusDto {
  @ApiProperty({ example: false, description: 'false blocks the user, true unblocks' })
  @IsBoolean({ message: 'validation.boolean' })
  isActive: boolean;
}

export const USER_SORT_FIELDS = ['name', 'email', 'createdAt', 'lastLoginAt'] as const;
export type UserSortField = (typeof USER_SORT_FIELDS)[number];

export class ListUsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ maxLength: 100, example: 'karimov', description: 'Name or email' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100, { message: 'validation.invalid' })
  search?: string;

  @ApiPropertyOptional({ enum: ROLE_CODES })
  @IsOptional()
  @IsIn(ROLE_CODES, { message: 'validation.enum' })
  role?: RoleCode;

  @ApiPropertyOptional({ enum: ['active', 'blocked'] })
  @IsOptional()
  @IsIn(['active', 'blocked'], { message: 'validation.enum' })
  status?: 'active' | 'blocked';

  @ApiPropertyOptional({ enum: USER_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(USER_SORT_FIELDS, { message: 'validation.enum' })
  sortBy: UserSortField = 'createdAt';
}
