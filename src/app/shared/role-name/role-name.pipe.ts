import { Pipe, PipeTransform } from "@angular/core";
import { roleName } from "../../core/auth/role.model";

/** The name of a role as the panel shows it */
@Pipe({ name: "roleName" })
export class RoleNamePipe implements PipeTransform {
  transform(role: { code: string; name: string }): string {
    return roleName(role);
  }
}
