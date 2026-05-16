import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { LoginService, LoginResult } from '../services/login.service';
import { ThemeService } from '../services/theme.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css'],
})
export class LoginComponent implements OnInit {
  loginForm: FormGroup;
  loading = false;
  errorMsg = '';
  showPassword = false;

  constructor(
    private fb: FormBuilder,
    private loginService: LoginService,
    private router: Router,
    public themeService: ThemeService
  ) {
    this.loginForm = this.fb.group({
      customerId: ['', [Validators.required]],
      password: ['', [Validators.required]],
      rememberMe: [false],
    });
  }

  ngOnInit(): void {
    this.themeService.initTheme();

    if (localStorage.getItem('rememberMe') === 'true') {
      this.loginForm.patchValue({
        customerId: localStorage.getItem('customerId') || '',
        rememberMe: true,
      });
    }
  }

  get customerId() {
    return this.loginForm.get('customerId');
  }

  get password() {
    return this.loginForm.get('password');
  }

  get rememberMe() {
    return this.loginForm.get('rememberMe');
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  submit(): void {
    this.errorMsg = '';
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.loading = true;
    const customerId = this.customerId?.value.trim();
    const password = this.password?.value;

    this.loginService.login(customerId, password).subscribe({
      next: (result: LoginResult) => {
        this.loading = false;
        if (result.status === 'S') {
          // Store normalized customer ID (pad to 10 digits) for dashboard API calls
          const normalizedId = String(customerId).trim().padStart(10, '0');
          sessionStorage.setItem('user', normalizedId);

          if (this.rememberMe?.value) {
            localStorage.setItem('rememberMe', 'true');
            localStorage.setItem('customerId', customerId);
          } else {
            localStorage.removeItem('rememberMe');
            localStorage.removeItem('customerId');
          }

          this.router.navigate(['/dashboard']);
        } else {
          this.errorMsg = result.message || 'Login failed. Please verify your credentials.';
        }
      },
      error: (error: any) => {
        this.loading = false;
        this.errorMsg =
          error?.message || 'Unable to connect to the SAP login service. Try again later.';
      },
    });
  }
}
