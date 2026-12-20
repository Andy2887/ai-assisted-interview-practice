import { useEffect, useState } from "react";
import { api, errorMessage } from "./api.js";

export default function App() {
  const [books, setBooks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loans, setLoans] = useState([]);
  const [overdue, setOverdue] = useState([]);
  const [memberId, setMemberId] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    const [bookData, memberData, loanData, overdueData] = await Promise.all([
      api.get(`/api/books/${availableOnly ? "?available=true" : ""}`),
      api.get("/api/members/"),
      api.get("/api/loans/?active=true"),
      api.get("/api/loans/overdue/"),
    ]);
    setBooks(bookData);
    setMembers(memberData);
    setLoans(loanData);
    setOverdue(overdueData);
    if (!memberId && memberData.length) setMemberId(String(memberData[0].id));
  }

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)));
  }, [availableOnly]);

  async function borrow(bookId) {
    setError("");
    try {
      await api.post("/api/loans/", { book: bookId, member: Number(memberId) });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function giveBack(loanId) {
    setError("");
    try {
      await api.post(`/api/loans/${loanId}/return/`);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <main>
      <h1>Library Lending</h1>
      {error && <p className="error">{error}</p>}

      <section className="card">
        <div className="row">
          <h2 style={{ margin: 0, flex: 1 }}>Books</h2>
          <label>
            Member{" "}
            <select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
            />{" "}
            Available only
          </label>
        </div>
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Author</th>
              <th>Available</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {books.map((book) => (
              <tr key={book.id}>
                <td>{book.title}</td>
                <td>{book.author}</td>
                <td>
                  {book.available_copies} / {book.total_copies}
                </td>
                <td>
                  <button className="primary" onClick={() => borrow(book.id)}>
                    Borrow
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2>Active loans</h2>
        <LoanTable loans={loans} onReturn={giveBack} />
      </section>

      <section className="card">
        <h2>Overdue</h2>
        <LoanTable loans={overdue} onReturn={giveBack} />
      </section>
    </main>
  );
}

function LoanTable({ loans, onReturn }) {
  if (!loans.length) return <p className="muted">Nothing here.</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>Book</th>
          <th>Member</th>
          <th>Borrowed</th>
          <th>Due</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {loans.map((loan) => (
          <tr key={loan.id}>
            <td>{loan.book_title}</td>
            <td>{loan.member_name}</td>
            <td>{loan.borrowed_on}</td>
            <td>{loan.due_on}</td>
            <td>
              <button onClick={() => onReturn(loan.id)}>Return</button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
