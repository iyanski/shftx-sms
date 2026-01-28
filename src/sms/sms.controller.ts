import { Controller, Post, Body, HttpCode, HttpStatus, Get } from '@nestjs/common';
import { SmsService } from './sms.service';
import { SendSmsDto } from './dto/send-sms.dto';

@Controller('sms')
export class SmsController {
  constructor(private readonly smsService: SmsService) {}

  @Post('send')
  @HttpCode(HttpStatus.OK)
  async sendSms(@Body() sendSmsDto: SendSmsDto) {
    await this.smsService.sendSms(sendSmsDto.phoneNumber, sendSmsDto.message);
    return {
      success: true,
      message: `SMS sent successfully to ${sendSmsDto.phoneNumber}`,
    };
  }

  @Get('status')
  getStatus() {
    return this.smsService.getStatus();
  }
}
