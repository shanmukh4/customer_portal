import { Component, Input } from '@angular/core';
import { Router } from '@angular/router';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.css'],
})
export class SidebarComponent {
  @Input() pageTitle: string = 'Dashboard';
  @Input() pageDescription: string = 'Performance overview and recent activity';
  @Input() activePage: 'dashboard' | 'finance' | 'profile' = 'dashboard';

  constructor(
    public themeService: ThemeService,
    private router: Router
  ) {}

  logout(): void {
    sessionStorage.clear();
    this.router.navigate(['/login']);
  }
}
