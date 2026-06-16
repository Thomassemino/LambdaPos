const status = (() => {
  try {
    return db.adminCommand({ replSetGetStatus: 1 });
  } catch (error) {
    if (!String(error).includes("no replset config has been received") && !String(error).includes("NotYetInitialized")) {
      throw error;
    }
    return null;
  }
})();

if (status?.ok === 1) {
  print("Replica set rs0 already initialized");
  quit(0);
}

print("Initializing MongoDB replica set rs0");
db.adminCommand({
  replSetInitiate: {
    _id: "rs0",
    members: [{ _id: 0, host: "mongo:27017" }],
  },
});

let ready = false;
for (let attempt = 0; attempt < 30; attempt += 1) {
  try {
    const current = db.adminCommand({ replSetGetStatus: 1 });
    if (current.ok === 1 && current.members?.some((member) => member.stateStr === "PRIMARY")) {
      ready = true;
      break;
    }
  } catch (error) {
    print(`Replica set not ready yet: ${error}`);
  }
  sleep(1000);
}

if (!ready) {
  print("Replica set rs0 did not become PRIMARY in time");
  quit(1);
}

print("Replica set rs0 ready");
