export class UserProfileEntity {
  id: number;
  username: string;
  email: string;
  role: string;
  firstName?: string | null;
  lastName?: string | null;
  phoneNumber?: string | null;
  avatarUrl?: string | null;
  authProvider?: string | null;
  createdAt: Date;
  updatedAt: Date;
}
