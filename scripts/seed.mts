import { seedDemo } from "../src/store/demo";
import { connect } from "./_db.mts";

const { store, close } = connect();
if ((await store.listServices()).length > 0) {
  console.log("Database already has services, so the demo data was not added.");
} else {
  await seedDemo(store);
  console.log("Demo data added (fictional salon, no personal data).");
}
await close();
