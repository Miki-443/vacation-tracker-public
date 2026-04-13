import { EmployeeScheduler } from "./components/EmployeeScheduler";
import { AuthProvider } from "../../contexts/AuthContext";

export default function App() {
  return (
    <AuthProvider>
      <EmployeeScheduler />
    </AuthProvider>
  );
}
