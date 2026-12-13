import "server-only";
import { type CollectionReference, type DocumentReference, type DocumentData, type Firestore } from "firebase-admin/firestore";
import { documentIdSchema } from "@/server/db/schemas/common";
import { getServerEnv } from "@/config/env";
import { rootCollections, type RootCollectionName } from "@/server/db/collections";
import { getAdminFirestore } from "@/lib/firebase/admin";

export function getDatabase(): Firestore {
  const env = getServerEnv();
  if (env.NODE_ENV === "production" && (env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST)) {
    throw new Error("Firebase emulator hosts must not be configured in production");
  }
  return getAdminFirestore();
}

export function collectionRef(name: RootCollectionName): CollectionReference<DocumentData> {
  return getDatabase().collection(rootCollections[name]);
}

export function documentRef(name: RootCollectionName, id: string): DocumentReference<DocumentData> {
  return collectionRef(name).doc(documentIdSchema.parse(id));
}

function childCollection(parent: DocumentReference<DocumentData>, name: "variants" | "addresses" | "items" | "events"): CollectionReference<DocumentData> {
  return parent.collection(name);
}

export const productVariantsRef = (productId: string) => childCollection(documentRef("products", productId), "variants");
export const customerAddressesRef = (customerId: string) => childCollection(documentRef("customerProfiles", customerId), "addresses");
export const orderItemsRef = (orderId: string) => childCollection(documentRef("orders", orderId), "items");
export const orderEventsRef = (orderId: string) => childCollection(documentRef("orders", orderId), "events");
export const returnItemsRef = (returnId: string) => childCollection(documentRef("returns", returnId), "items");
