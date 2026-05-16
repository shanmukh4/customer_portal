import { Component, OnInit } from '@angular/core';
import { ProfileService, ProfileData } from './profile.service';
import { ThemeService } from '../services/theme.service';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.css'],
})
export class ProfileComponent implements OnInit {
  profileData: ProfileData | null = null;
  loading = true;
  errorMessage = '';

  constructor(
    private profileService: ProfileService,
    public themeService: ThemeService
  ) {}

  ngOnInit(): void {
    this.themeService.initTheme();
    this.loadProfile();
  }

  private loadProfile(): void {
    const customerId = sessionStorage.getItem('user');
    if (!customerId) {
      this.errorMessage = 'Customer ID not found. Please login again.';
      this.loading = false;
      return;
    }

    this.loading = true;
    this.errorMessage = '';

    this.profileService.getProfile(customerId).subscribe({
      next: (data) => {
        this.profileData = data;
        this.loading = false;
      },
      error: (error) => {
        this.errorMessage = error.message || 'Failed to load profile data.';
        this.loading = false;
      },
    });
  }

  retry(): void {
    this.loadProfile();
  }
}