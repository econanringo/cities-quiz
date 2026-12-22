import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable, shareReplay } from "rxjs";
import { Municipality } from "../models/municipality";

@Injectable({
  providedIn: 'root'
})
export class MunicipalityService {
  private readonly http = inject(HttpClient);
  private readonly dataUrl = 'data/municipalities.json';
  private readonly municipalities$ = this.http.get<Municipality[]>(this.dataUrl).pipe(shareReplay(1));

  getAll(): Observable<Municipality[]> {
    return this.municipalities$;
  }
}