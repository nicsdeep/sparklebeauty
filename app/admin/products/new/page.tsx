import { ProductForm } from "../product-form";
import { loadProductFormOptions } from "../form-data";

// Making a studio picture (makeStudioPhoto) waits for OpenAI, which can take over a minute.
export const maxDuration = 180;

export const metadata = { title: "Add Product" };

export default async function NewProductPage() {
  const { categories, brands, optionValues } = await loadProductFormOptions();
  return <ProductForm categories={categories} brands={brands} optionValues={optionValues} />;
}
