import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home').then(m => m.Home)
  },
  {
    path: 'solo',
    loadComponent: () => import('./pages/solo/solo').then(m => m.Solo)
  },
  {
    path: 'online/create',
    loadComponent: () => import('./pages/online/create-room').then(m => m.CreateRoom)
  },
  {
    path: 'online/join',
    loadComponent: () => import('./pages/online/join-room').then(m => m.JoinRoom)
  },
  {
    path: 'online/lobby',
    loadComponent: () => import('./pages/online/lobby').then(m => m.Lobby)
  },
  {
    path: 'online/match',
    loadComponent: () => import('./pages/online/match-play').then(m => m.MatchPlay)
  },
  {
    path: 'terms',
    title: '利用規約 | 市クイズ',
    data: { kind: 'terms' },
    loadComponent: () => import('./pages/legal/legal').then(m => m.Legal)
  },
  {
    path: 'privacy',
    title: 'プライバシーポリシー | 市クイズ',
    data: { kind: 'privacy' },
    loadComponent: () => import('./pages/legal/legal').then(m => m.Legal)
  },
  {
    path: 'cookie',
    title: 'クッキーポリシー | 市クイズ',
    data: { kind: 'cookie' },
    loadComponent: () => import('./pages/legal/legal').then(m => m.Legal)
  },
  {
    path: '**',
    redirectTo: ''
  }
];
