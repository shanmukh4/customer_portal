import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ThemeService } from './services/theme.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent implements OnInit {
  showSidebar = false;
  sidebarTitle = '';
  sidebarDescription = '';
  activePage = '';

  constructor(
    public themeService: ThemeService,
    private router: Router,
    private activatedRoute: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.themeService.initTheme();
    this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(() => {
      this.updateSidebarState();
    });
    this.updateSidebarState();
  }

  private updateSidebarState(): void {
    const deepestRoute = this.getDeepestChild(this.activatedRoute);
    const routeData = deepestRoute.snapshot.data || {};
    const path = this.router.url.split('?')[0];

    this.showSidebar = path !== '/login' && path !== '/';
    this.sidebarTitle = routeData.title || '';
    this.sidebarDescription = routeData.description || '';
    this.activePage = routeData.activePage || this.mapPathToPage(path);
  }

  private getDeepestChild(route: ActivatedRoute): ActivatedRoute {
    let child = route;
    while (child.firstChild) {
      child = child.firstChild;
    }
    return child;
  }

  private mapPathToPage(path: string): string {
    if (path.startsWith('/dashboard')) {
      return 'dashboard';
    }
    if (path.startsWith('/finance')) {
      return 'finance';
    }
    if (path.startsWith('/profile')) {
      return 'profile';
    }
    return '';
  }
}
