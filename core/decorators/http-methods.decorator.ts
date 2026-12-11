import { HttpMethods, ControllerDecoratorParams } from '../enums';

const asyncWrap = (fn: Function) =>
  function (this: any, req: any, res: any, next: any) {
    Promise.resolve(fn.call(this, req, res, next)).catch(next);
  };

function createRouteMethod(method: HttpMethods) {
  return function (path?: string): Function {
    return function (target: any, propertyKey: string): void {
      Reflect.defineMetadata(ControllerDecoratorParams.Path, path, target, propertyKey);
      Reflect.defineMetadata(ControllerDecoratorParams.Method, method, target, propertyKey);
      // Wrap the original method so rejections are forwarded to Express
      const original = target[propertyKey];
      target[propertyKey] = asyncWrap(original);
    };
  };
}

export const Get = createRouteMethod(HttpMethods.Get);
export const Post = createRouteMethod(HttpMethods.Post);
export const Put = createRouteMethod(HttpMethods.Put);
export const Patch = createRouteMethod(HttpMethods.Patch);
export const Delete = createRouteMethod(HttpMethods.Delete);
