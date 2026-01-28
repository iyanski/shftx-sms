# SIM800C SMS API

A NestJS API endpoint for sending SMS messages via SIM800C GSM module.

## Features

- RESTful API endpoint to send SMS messages
- Automatic serial port connection management
- SIM800C device initialization and health checking
- Request validation using class-validator
- Status endpoint to check device connection

## Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- SIM800C GSM module connected via USB/Serial
- Linux/macOS/Windows with serial port access

## Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file based on `.env.example`:
```bash
cp .env.example .env
```

3. Configure your SIM800C serial port path and baud rate in `.env`:
```env
SIM800C_SERIAL_PATH=/dev/ttyUSB0  # Linux
# or
SIM800C_SERIAL_PATH=/dev/cu.usbserial  # macOS
# or
SIM800C_SERIAL_PATH=COM3  # Windows

SIM800C_BAUD_RATE=9600
PORT=3000
```

## Finding Your Serial Port

### Linux
```bash
ls /dev/ttyUSB*  # or /dev/ttyACM*
```

### macOS
```bash
ls /dev/cu.*
```

### Windows
Check Device Manager for COM ports.

## Running the Application

### Development
```bash
npm run start:dev
```

### Production
```bash
npm run build
npm run start:prod
```

The API will be available at `http://localhost:3000` (or the port specified in `.env`).

## API Endpoints

### Send SMS
**POST** `/sms/send`

Send an SMS message via SIM800C.

**Request Body:**
```json
{
  "phoneNumber": "+1234567890",
  "message": "Hello, this is a test message!"
}
```

**Response:**
```json
{
  "success": true,
  "message": "SMS sent successfully to +1234567890"
}
```

**Example using curl:**
```bash
curl -X POST http://localhost:3000/sms/send \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "+1234567890",
    "message": "Hello from SIM800C!"
  }'
```

### Get Status
**GET** `/sms/status`

Check the SIM800C device connection status.

**Response:**
```json
{
  "ready": true,
  "port": "/dev/ttyUSB0",
  "baudRate": 9600
}
```

## Project Structure

```
src/
├── main.ts                 # Application entry point
├── app.module.ts          # Root module
└── sms/
    ├── sms.module.ts      # SMS module
    ├── sms.controller.ts # SMS controller (endpoints)
    ├── sms.service.ts     # SIM800C communication logic
    └── dto/
        └── send-sms.dto.ts # Request validation DTO
```

## How It Works

1. On application startup, the `SmsService` initializes the serial port connection to the SIM800C module.
2. It sends an `AT` command to verify the connection.
3. When a POST request is received at `/sms/send`:
   - The request is validated (phone number and message are required)
   - The service sets the SMS mode to text (`AT+CMGF=1`)
   - It sends the phone number command (`AT+CMGS="..."`)
   - It sends the message content terminated with Ctrl+Z (ASCII 26)
   - The module sends the SMS and responds with OK

## Troubleshooting

### Serial Port Permission Issues (Linux)
If you get permission denied errors:
```bash
sudo usermod -a -G dialout $USER
# Then logout and login again
```

### Device Not Found
- Verify the SIM800C is connected and powered on
- Check the serial port path in `.env`
- Ensure no other application is using the serial port

### SMS Not Sending
- Verify the SIM card is inserted and has credit
- Check network signal strength
- Ensure the phone number format is correct (with country code, e.g., +1234567890)
- Check application logs for detailed error messages

## License

MIT
