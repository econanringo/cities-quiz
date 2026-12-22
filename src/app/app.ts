import { Component, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { MunicipalityService } from './services/municipality.service';

@Component({
  selector: 'app-root',
  imports: [AsyncPipe],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {

  private readonly municipalityService =
    inject(MunicipalityService);

  readonly municipalities$ =
    this.municipalityService.getAll();
}