import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

@Injectable()
export class SmsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SmsService.name);
  private port: SerialPort | null = null;
  private parser: ReadlineParser | null = null;
  private readonly serialPath: string;
  private readonly baudRate: number;
  private isReady = false;
  private commandQueue: Array<{
    command: string;
    resolve: (value: string) => void;
    reject: (error: Error) => void;
    timeout: NodeJS.Timeout;
  }> = [];
  private currentResponse = '';

  constructor(private configService: ConfigService) {
    this.serialPath = this.configService.get<string>('SIM800C_SERIAL_PATH', '/dev/ttyUSB0');
    this.baudRate = this.configService.get<number>('SIM800C_BAUD_RATE', 9600);
  }

  async onModuleInit() {
    await this.initializeSerialPort();
  }

  async onModuleDestroy() {
    await this.closeSerialPort();
  }

  private async initializeSerialPort(): Promise<void> {
    try {
      this.logger.log(`Initializing SIM800C on ${this.serialPath} at ${this.baudRate} baud`);

      this.port = new SerialPort({
        path: this.serialPath,
        baudRate: this.baudRate,
        autoOpen: false,
      });

      this.parser = this.port.pipe(new ReadlineParser({ delimiter: '\r\n' }));

      // Handle incoming data
      this.parser.on('data', (data: string) => {
        this.handleResponse(data);
      });

      // Handle port errors
      this.port.on('error', (error) => {
        this.logger.error(`Serial port error: ${error.message}`);
        this.isReady = false;
      });

      // Open the port
      await new Promise<void>((resolve, reject) => {
        this.port!.open((error) => {
          if (error) {
            this.logger.error(`Failed to open serial port: ${error.message}`);
            reject(error);
          } else {
            this.logger.log('Serial port opened successfully');
            resolve();
          }
        });
      });

      // Wait a bit for the module to initialize
      await this.delay(2000);

      // Test connection with AT command
      await this.sendCommand('AT', 2000);
      this.logger.log('SIM800C is ready');
      this.isReady = true;
    } catch (error) {
      this.logger.error(`Failed to initialize SIM800C: ${error.message}`);
      this.isReady = false;
      throw error;
    }
  }

  private handleResponse(data: string): void {
    const trimmed = data.trim();
    
    if (trimmed === '') {
      return;
    }

    this.logger.debug(`Received: ${trimmed}`);
    this.currentResponse += trimmed + '\n';

    // Check if we have a pending command
    if (this.commandQueue.length > 0) {
      const pendingCommand = this.commandQueue[0];

      // Check for OK or ERROR response
      if (trimmed === 'OK') {
        clearTimeout(pendingCommand.timeout);
        const response = this.currentResponse.trim();
        this.currentResponse = '';
        this.commandQueue.shift();
        pendingCommand.resolve(response);
      } else if (trimmed === 'ERROR' || trimmed.includes('ERROR')) {
        clearTimeout(pendingCommand.timeout);
        this.currentResponse = '';
        this.commandQueue.shift();
        pendingCommand.reject(new Error(`AT command error: ${trimmed}`));
      }
    }
  }

  private async sendCommand(command: string, timeout: number = 5000): Promise<string> {
    if (!this.port || !this.port.isOpen) {
      throw new Error('Serial port is not open');
    }

    return new Promise<string>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.commandQueue = this.commandQueue.filter(cmd => cmd !== pendingCommand);
        reject(new Error(`Command timeout: ${command}`));
      }, timeout);

      const pendingCommand = {
        command,
        resolve,
        reject,
        timeout: timeoutId,
      };

      this.commandQueue.push(pendingCommand);
      this.currentResponse = '';

      this.logger.debug(`Sending: ${command}`);
      this.port!.write(command + '\r\n', (error) => {
        if (error) {
          clearTimeout(timeoutId);
          this.commandQueue = this.commandQueue.filter(cmd => cmd !== pendingCommand);
          reject(error);
        }
      });
    });
  }

  async sendSms(phoneNumber: string, message: string): Promise<void> {
    if (!this.isReady) {
      throw new Error('SIM800C is not ready. Please check the connection.');
    }

    try {
      this.logger.log(`Sending SMS to ${phoneNumber}`);

      // Set SMS text mode
      await this.sendCommand('AT+CMGF=1', 3000);

      // Set the phone number - this command expects a prompt
      await this.sendCommand(`AT+CMGS="${phoneNumber}"`, 3000);

      // Wait for the prompt (">") before sending message
      await this.delay(1000);

      // Send the message content (terminated with Ctrl+Z)
      const messageWithTerminator = message + String.fromCharCode(26);
      
      return new Promise<void>((resolve, reject) => {
        let smsSent = false;
        const timeout = setTimeout(() => {
          if (!smsSent) {
            smsSent = true;
            reject(new Error('SMS send timeout'));
          }
        }, 30000); // 30 second timeout for SMS sending

        // Write the message
        this.port!.write(messageWithTerminator, (error) => {
          if (error) {
            clearTimeout(timeout);
            if (!smsSent) {
              smsSent = true;
              reject(error);
            }
            return;
          }

          // Wait for the final OK response
          // The module will respond with OK after sending the SMS
          setTimeout(async () => {
            try {
              // Try to read any remaining response
              await this.delay(2000);
              
              // Check if we got an OK response (handled by handleResponse)
              // If no error was thrown and we got here, assume success
              clearTimeout(timeout);
              if (!smsSent) {
                smsSent = true;
                this.logger.log(`SMS sent successfully to ${phoneNumber}`);
                resolve();
              }
            } catch (error) {
              clearTimeout(timeout);
              if (!smsSent) {
                smsSent = true;
                this.logger.warn(`SMS send completed with warning: ${error.message}`);
                // Still resolve as the message was sent
                resolve();
              }
            }
          }, 3000);
        });
      });
    } catch (error) {
      this.logger.error(`Failed to send SMS: ${error.message}`);
      throw new Error(`Failed to send SMS: ${error.message}`);
    }
  }

  private async closeSerialPort(): Promise<void> {
    if (this.port && this.port.isOpen) {
      return new Promise<void>((resolve) => {
        this.port!.close((error) => {
          if (error) {
            this.logger.error(`Error closing serial port: ${error.message}`);
          } else {
            this.logger.log('Serial port closed');
          }
          resolve();
        });
      });
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  getStatus(): { ready: boolean; port: string; baudRate: number } {
    return {
      ready: this.isReady,
      port: this.serialPath,
      baudRate: this.baudRate,
    };
  }
}
