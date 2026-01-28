import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class SendSmsDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+?[1-9]\d{1,14}$/, {
    message: 'phoneNumber must be a valid phone number (E.164 format recommended, e.g., +1234567890)',
  })
  phoneNumber: string;

  @IsString()
  @IsNotEmpty()
  message: string;
}
