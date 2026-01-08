    // const url = `http://employee-service-dev:4005/employees/internal/users/${userUuid}`;
// src/course/me/employee.client.ts (or user.client.ts)
import { HttpService } from '@nestjs/axios';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { lastValueFrom } from 'rxjs';

@Injectable()
export class UserClient {
  constructor(private readonly http: HttpService) {}

  async getUserSnapshot(userUuid: string, authToken?:string) {
    console.log("hello jp")
    const url = `http://employee-service-dev:4005/employees/internal/users/${userUuid}`;

    try {
      console.log('token : ', process.env.INTERNAL_SERVICE_TOKEN);
      const res = await lastValueFrom(
        this.http.get(url, {
          headers: {
            'x-internal-token': process.env.INTERNAL_SERVICE_TOKEN ?? '',
            'authorization': authToken,
          },
        }),
      );

      const data = res.data;
      return {
        name: data.fullName ?? null,
        avatar: data.profilePhotoUrl ?? null,
        email: data.email ?? null,
      };
    } catch (e: any) {
      if (e?.response?.status === 401) {
        throw new UnauthorizedException('User service internal token invalid');
      }
      throw e;
    }
  }
}
